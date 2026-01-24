import { Redis } from "@upstash/redis";

let _redis: Redis | null = null;

export function getRedis() {
  if (_redis) return _redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error("Missing UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN");
  }
  if (!url.startsWith("https://")) {
    throw new Error(
      `Invalid UPSTASH_REDIS_REST_URL (must start with https://). Received: "${url}"`
    );
  }

  _redis = new Redis({ url, token });
  return _redis;
}

export function orderKey(orderId: string) {
  return `order:${orderId}`;
}
