import { NextResponse } from "next/server";
import { CreateOrderSchema } from "@/lib/validators";
import { getRedis, orderKey } from "@/lib/redis";

export const runtime = "nodejs";

function jsonError(message: string, extra?: any, status = 400) {
  return NextResponse.json(
    { ok: false, error: message, ...extra },
    { status }
  );
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonError("Body harus JSON");

    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Input tidak valid", {
        issues: parsed.error.issues,
        receivedKeys: Object.keys(body || {}),
      });
    }

    const { email, category, imageBase64 } = parsed.data;

    const redis = getRedis();
    const orderId = `ORD-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`.toUpperCase();

    await redis.hset(orderKey(orderId), {
      status: "CREATED",
      email,
      category,
      imageBase64,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, orderId });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ ok: false, error: "Server error", detail: String(e?.message || e) }, { status: 500 });
  }
}
