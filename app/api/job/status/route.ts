import { NextResponse } from "next/server";
import { getRedis, orderKey } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId");

  if (!orderId) {
    return NextResponse.json({ error: "orderId tidak ada" }, { status: 400 });
  }

  const redis = getRedis();
  const data = await redis.hgetall(orderKey(orderId));

  return NextResponse.json(data || {});
}
