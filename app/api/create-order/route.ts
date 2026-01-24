import { NextResponse } from "next/server";
import { CreateOrderSchema } from "@/lib/validators";
import { getRedis, orderKey } from "@/lib/redis";

function makeOrderId() {
  return `ORD-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`.toUpperCase();
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid", details: parsed.error.flatten() }, { status: 400 });
    }

    const { email, category, imageBase64 } = parsed.data;
    const orderId = makeOrderId();
    const redis = getRedis();

    // Simpan order status = WAITING_PAYMENT
    await redis.hset(orderKey(orderId), {
      orderId,
      email,
      category,
      imageBase64, // V1 simpan sementara; nanti versi lebih rapi: upload dulu ke cloudinary
      status: "WAITING_PAYMENT",
      createdAt: new Date().toISOString(),
    });

    // URL Lynk produk kamu (tetap)
    // NOTE: Lynk tidak selalu support passing metadata.
    // Kita tambahin ?orderId=... untuk tracking; kalau Lynk ignore, minimal user balik ke status page.
    const lynkUrl = `https://lynk.id/ruangsistemhidup?orderId=${encodeURIComponent(orderId)}`;

    // URL status untuk user setelah bayar (kita tampilkan)
    const statusUrl = `${process.env.SITE_URL}/status?orderId=${encodeURIComponent(orderId)}`;

    return NextResponse.json({
      orderId,
      lynkUrl,
      statusUrl,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
