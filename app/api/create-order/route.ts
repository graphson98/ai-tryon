import { NextResponse } from "next/server";
import { CreateOrderSchema } from "@/lib/validators";
import { getRedis, orderKey } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function makeOrderId() {
  return `ORD-${Date.now()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = CreateOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Input tidak valid", detail: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { email, category, garmentImageUrl } = parsed.data;

    const redis = getRedis();
    const orderId = makeOrderId();

    // Simpan data order
    await redis.hset(orderKey(orderId), {
      orderId,
      email,
      category,
      garmentImageUrl,
      status: "CREATED",
      createdAt: new Date().toISOString(),
    });

    // Status page untuk polling
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "";
    const statusUrl = `${baseUrl}/status?orderId=${encodeURIComponent(orderId)}`;

    // OPTIONAL: kalau kamu punya payment link Lynk yang bisa dikasih param orderId
    // Misal: https://lynk.id/ruangsistemhidup/checkout?orderId=....
    const paymentBase = process.env.LYNK_PAYMENT_BASE_URL; // optional
    const paymentUrl = paymentBase ? `${paymentBase}?orderId=${encodeURIComponent(orderId)}` : undefined;

    return NextResponse.json({ orderId, statusUrl, paymentUrl });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
