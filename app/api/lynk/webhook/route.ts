import { NextResponse } from "next/server";
import { getRedis, orderKey } from "@/lib/redis";

export const runtime = "nodejs";

function ok(data: any = {}, status = 200) {
  return NextResponse.json({ ok: true, ...data }, { status });
}
function bad(message: string, extra: any = {}, status = 400) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

function mask(str: string, keep = 4) {
  if (!str) return "";
  if (str.length <= keep) return "*".repeat(str.length);
  return "*".repeat(str.length - keep) + str.slice(-keep);
}

/**
 * GET /api/lynk/webhook
 * Untuk test/healthcheck (browser/Lynk test)
 */
export async function GET() {
  const hasSecret = !!process.env.LYNK_WEBHOOK_SECRET;
  const hasRedis =
    !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;

  return ok({
    route: "/api/lynk/webhook",
    method: "GET",
    status: "alive",
    env: {
      LYNK_WEBHOOK_SECRET: hasSecret ? mask(process.env.LYNK_WEBHOOK_SECRET!) : null,
      UPSTASH_REDIS_REST_URL: !!process.env.UPSTASH_REDIS_REST_URL,
      UPSTASH_REDIS_REST_TOKEN: !!process.env.UPSTASH_REDIS_REST_TOKEN,
    },
    note: "Webhook menerima POST dari Lynk. GET ini cuma untuk test.",
  });
}

/**
 * POST /api/lynk/webhook
 * Webhook dari Lynk (pembayaran sukses/failed)
 */
export async function POST(req: Request) {
  const requestId = crypto.randomUUID();

  try {
    const secret = process.env.LYNK_WEBHOOK_SECRET || "";

    // 1) Ambil raw body (penting untuk debugging + verifikasi)
    const rawBody = await req.text();
    let body: any = null;

    try {
      body = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      // biarin null, nanti kita balikin error json
    }

    // 2) Ambil header yang mungkin dipakai Lynk untuk signature/merchant key
    // (karena format Lynk bisa beda-beda, kita ambil beberapa kemungkinan)
    const hMerchant =
      req.headers.get("x-merchant-key") ||
      req.headers.get("x-lynk-merchant-key") ||
      req.headers.get("merchant-key") ||
      req.headers.get("x-webhook-secret") ||
      req.headers.get("x-lynk-signature") ||
      "";

    // 3) Kalau secret ada, lakukan validasi sederhana:
    // - Jika Lynk memang kirim merchant key di header salah satu di atas, cocokkan.
    // - Kalau Lynk ternyata tidak kirim di header, jangan langsung fail keras dulu,
    //   kita tetap terima tapi kasih warning di logs (biar kamu bisa lihat format payloadnya dulu).
    const strict = true; // ubah ke false kalau mau longgar dulu

    if (strict && secret) {
      if (!hMerchant) {
        console.warn("[lynk-webhook] missing signature header", { requestId });
        return bad(
          "Missing webhook signature header",
          { requestId, hint: "Pastikan Lynk mengirim merchant key/signature di header." },
          401
        );
      }
      if (hMerchant !== secret) {
        console.warn("[lynk-webhook] invalid secret", {
          requestId,
          got: mask(hMerchant),
        });
        return bad(
          "Invalid webhook secret",
          { requestId, got: mask(hMerchant) },
          401
        );
      }
    }

    if (!body) {
      return bad("Body harus JSON", { requestId, rawPreview: rawBody?.slice(0, 120) });
    }

    // 4) Normalisasi: kita cari orderId & status dari beberapa kemungkinan field
    // Karena struktur webhook tiap payment gateway bisa beda
    const orderId =
      body?.orderId ||
      body?.metadata?.orderId ||
      body?.data?.orderId ||
      body?.reference_id ||
      body?.referenceId ||
      body?.external_id ||
      body?.externalId ||
      body?.trx_id ||
      body?.trxId ||
      "";

    const paymentStatus =
      body?.status ||
      body?.payment_status ||
      body?.paymentStatus ||
      body?.data?.status ||
      body?.data?.payment_status ||
      "";

    // 5) Minimal harus ada orderId biar kita bisa update order di Redis
    if (!orderId) {
      console.warn("[lynk-webhook] orderId not found", { requestId, body });
      return bad("orderId tidak ditemukan di payload webhook", {
        requestId,
        hint: "Cek field yang dikirim Lynk, lalu mapping ulang orderId.",
        receivedKeys: Object.keys(body || {}),
      });
    }

    // 6) Update Redis: simpan payload untuk audit + update status
    const redis = getRedis();
    const key = orderKey(orderId);

    await redis.hset(key, {
      paymentStatus: String(paymentStatus || "UNKNOWN"),
      webhookReceivedAt: new Date().toISOString(),
      webhookRequestId: requestId,
      webhookRaw: rawBody.slice(0, 5000), // biar aman, jangan kebanyakan
    });

    console.log("[lynk-webhook] received", {
      requestId,
      orderId,
      paymentStatus,
    });

    return ok({ requestId, orderId, paymentStatus });
  } catch (e: any) {
    console.error("[lynk-webhook] error", { requestId, error: String(e?.message || e) });
    return NextResponse.json(
      { ok: false, error: "Server error", requestId, detail: String(e?.message || e) },
      { status: 500 }
    );
  }
}
