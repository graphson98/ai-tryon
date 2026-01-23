import { NextResponse } from "next/server";
import { redis, orderKey } from "@/lib/redis";
import { uploadBase64Image } from "@/lib/cloudinary";
import { runTryOn } from "@/lib/replicate";
import { sendResultEmail } from "@/lib/email";
import { getResend } from "@/lib/resend"

/**
 * IMPORTANT:
 * Payload webhook Lynk bisa beda-beda.
 * Kita bikin tolerant:
 * - ambil orderId dari query param atau dari body field (kalau ada)
 * - ambil status payment dari body
 * 
 * Nanti kamu tinggal cocokkan field aslinya dari Lynk dashboard webhook logs.
 */
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const orderIdFromQuery = url.searchParams.get("orderId");

    const body = await req.json().catch(() => ({}));
    const orderId = orderIdFromQuery || body.orderId || body.external_id || body.reference_id;

    if (!orderId) {
      return NextResponse.json({ error: "orderId tidak ditemukan" }, { status: 400 });
    }

    
    // status paid? (sesuaikan dengan payload Lynk kamu)
    const paid =
      body.status === "PAID" ||
      body.payment_status === "PAID" ||
      body.event === "payment.success" ||
      body.paid === true;

    if (!paid) {
      // kalau bukan paid, kita cuma log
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

    // 1) Upload input image ke Cloudinary
    await redis.hset(orderKey(orderId), { status: "UPLOADING_INPUT" });
    const inputUrl = await uploadBase64Image(data.imageBase64, "tryon/input");

    // 2) Run Try-on
    await redis.hset(orderKey(orderId), { status: "GENERATING", inputUrl });

    const prediction = await runTryOn({
      garment_image_url: inputUrl,
      category: data.category as "KAOS_KEMEJA" | "MUKENA",
    });

    // Polling prediction sampai selesai (simple V1)
    // Untuk Vercel serverless, ini bisa timeout kalau terlalu lama.
    // Kalau ini kejadian, kita pindah ke background queue (Upstash QStash). Tapi V1 kita coba dulu.
    const start = Date.now();
    let current = prediction;

    while (current.status !== "succeeded" && current.status !== "failed") {
      if (Date.now() - start > 90_000) break; // 90 detik max
      await new Promise((r) => setTimeout(r, 2500));
      // @ts-ignore
      current = await (await import("replicate")).default.prototype.predictions.get.call(
        // hacky, lebih baik kita tulis wrapper getPrediction; tapi ini cukup untuk V1
        null,
        current.id
      );
    }

    if (current.status !== "succeeded") {
      await redis.hset(orderKey(orderId), { status: "ERROR_GENERATE", replicateStatus: current.status });
      return NextResponse.json({ error: "Generate gagal / timeout" }, { status: 500 });
    }

    // 3) Ambil output (tiap model beda output format)
    // Misal output berupa URL string atau array url:
    const output = (current as any).output;
    const outputUrl = Array.isArray(output) ? output[0] : output;

    if (!outputUrl || typeof outputUrl !== "string") {
      await redis.hset(orderKey(orderId), { status: "ERROR_NO_OUTPUT" });
      return NextResponse.json({ error: "Output kosong" }, { status: 500 });
    }

    // 4) (Opsional) re-upload output ke Cloudinary biar permanen
    await redis.hset(orderKey(orderId), { status: "SAVING_OUTPUT" });
    const resultUrl = outputUrl; // V1 langsung pakai outputUrl; V2 uploadBase64Image kalau output base64
const resend = getResend();
    // 5) Save status + email
    await redis.hset(orderKey(orderId), {
      status: "DONE",
      resultUrl,
      doneAt: new Date().toISOString(),
    });

    await sendResultEmail({
      to: data.email,
      orderId,
      resultUrl,
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Webhook server error" }, { status: 500 });
  }
}
