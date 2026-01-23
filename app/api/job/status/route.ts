import { NextResponse } from "next/server";
import { redis, orderKey } from "@/lib/redis";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId");

  if (!orderId) return NextResponse.json({ error: "orderId required" }, { status: 400 });

  const data = await redis.hgetall(orderKey(orderId));
  if (!data) return NextResponse.json({ error: "order not found" }, { status: 404 });

  return NextResponse.json(data);
}
