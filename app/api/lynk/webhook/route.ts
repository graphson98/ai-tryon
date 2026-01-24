import { NextResponse } from "next/server";
import { getRedis, orderKey } from "@/lib/redis";

/**
 * Webhook Lynk -> (paid) -> ambil order di Redis -> upload -> try-on -> email result
 * Fix utama:
 * - Hindari import modul yg bikin "new Resend()" / Redis client di TOP-LEVEL
 *   karena Vercel build akan evaluate file ini dan bisa fail kalau ENV belum kebaca.
 */

export const runtime = "nodejs";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const orderIdFromQuery = url.searchParams.get("orderId");

    // body bisa kosong / bukan JSON -> amanin
    const body: any = await req.json().catch(() => ({}));

    const orderId =
      orderIdFromQuery ||
      body.orderId ||
      body.external_id ||
      body.externalId ||
      body.reference_id ||
      body.referenceId ||
      body.id;

    if (!orderId) {
      return NextResponse.json({ error: "orderId tidak ditemukan" }, { status: 400 });
    }

    // paid? (tolerant)
    const paid =
      body.status === "PAID" ||
      body.payment_status === "PAID" ||
      body.paymentStatus === "PAID" ||
      body.event === "payment.success" ||
      body.event === "payment_paid" ||
      body.paid === true;

    // Lazy import (baru jalan ketika webhook beneran dipanggil)
    const redis = getRedis();

    if (!paid) {
      await redis.hset(orderKey(orderId), { status: "WEBHOOK_RECEIVED_NOT_PAID" });
      return NextResponse.json({ ok: true });
    }

    // Mark paid
    await redis.hset(orderKey(orderId), { status: "PAID" });

    // Load order data
    const data = await redis.hgetall<Record<string, string>>(orderKey(orderId));

    if (!data?.imageBase64 || !data?.email || !data?.category) {
      await redis.hset(orderKey(orderId), { status: "ERROR_MISSING_DATA" });
      return NextResponse.json({ error: "Data order tidak lengkap" }, { status: 400 });
    }

    // 1) Upload input image -> Cloudinary
    await redis.hset(orderKey(orderId), { status: "UPLOADING_INPUT" });
    const { uploadBase64Image } = await import("@/lib/cloudinary");
    const inputUrl = await uploadBase64Image(data.imageBase64, "tryon/input");

    // 2) Run Try-on (Replicate)
    await redis.hset(orderKey(orderId), { status: "GENERATING", inputUrl });

    const { runTryOn, getPrediction } = await import("@/lib/replicate");
    const prediction = await runTryOn({
      garment_image_url: inputUrl,
      category: data.category as "KAOS_KEMEJA" | "MUKENA",
    });

    // Polling sampai selesai (max 90 detik)
    const start = Date.now();
    let current = prediction;

    while (current.status !== "succeeded" && current.status !== "failed") {
      if (Date.now() - start > 90_000) break;
      await sleep(2500);
      current = await getPrediction(current.id);
    }

    if (current.status !== "succeeded") {
      await redis.hset(orderKey(orderId), {
        status: "ERROR_GENERATE",
        replicateStatus: String(current.status),
      });
      return NextResponse.json({ error: "Generate gagal / timeout" }, { status: 500 });
    }

    // 3) Ambil output url
    const output: any = (current as any).output;
    const outputUrl = Array.isArray(output) ? output?.[0] : output;

    if (!outputUrl || typeof outputUrl !== "string") {
      await redis.hset(orderKey(orderId), { status: "ERROR_NO_OUTPUT" });
      return NextResponse.json({ error: "Output kosong" }, { status: 500 });
    }

    // 4) (Opsional) upload output ke Cloudinary
    // V1: langsung pakai outputUrl
    await redis.hset(orderKey(orderId), { status: "SAVING_OUTPUT" });
    const resultUrl = outputUrl;

    // 5) Save + Email
    await redis.hset(orderKey(orderId), {
      status: "DONE",
      resultUrl,
      doneAt: new Date().toISOString(),
    });

    // Lazy import email (biar tidak ngebom saat build)
    const { sendResultEmail } = await import("@/lib/email");
    await sendResultEmail({
      to: data.email,
      orderId,
      resultUrl,
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json(
      { error: "Webhook server error", detail: e?.message || String(e) },
      { status: 500 }
    );
  }
}
