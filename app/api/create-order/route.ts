import { NextResponse } from "next/server";
import { CreateOrderSchema } from "@/lib/validators";
import { getRedis, orderKey } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, extra?: any, status = 400) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

function normalizeCategory(input: any): "KAOS_KEMEJA" | "MUKENA" | null {
  const v = String(input ?? "").trim();

  // sudah benar
  if (v === "KAOS_KEMEJA" || v === "MUKENA") return v;

  // kemungkinan dari UI (label)
  const lower = v.toLowerCase();
  if (lower.includes("kaos") || lower.includes("kemeja")) return "KAOS_KEMEJA";
  if (lower.includes("mukena")) return "MUKENA";

  return null;
}

function extFromMime(mime: string) {
  if (!mime) return "png";
  if (mime.includes("jpeg")) return "jpg";
  if (mime.includes("jpg")) return "jpg";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  return "png";
}

function bufferToBase64(buffer: ArrayBuffer) {
  return Buffer.from(buffer).toString("base64");
}

async function parseRequestBody(req: Request) {
  const ct = req.headers.get("content-type") || "";

  // ✅ Kalau JSON, parse JSON saja (jangan coba formData)
  if (ct.includes("application/json")) {
    const raw = await req.json().catch(() => null);
    return { mode: "json" as const, raw };
  }

  // ✅ Kalau multipart/form-data, parse formData saja
  if (ct.includes("multipart/form-data")) {
    const fd = await req.formData();
    const raw: any = {};

    // ambil field string
    for (const [k, v] of fd.entries()) {
      if (typeof v === "string") raw[k] = v;
    }

    // ambil file dari beberapa key umum
    const fileKeys = ["file", "image", "photo", "pakaian", "garment"];
    let file: File | null = null;
    let usedKey: string | null = null;

    for (const key of fileKeys) {
      const maybe = fd.get(key);
      if (maybe && typeof maybe !== "string") {
        file = maybe as File;
        usedKey = key;
        break;
      }
    }

    raw.__fileKey = usedKey;

    // kalau ada imageBase64 string langsung
    const imageBase64Str = fd.get("imageBase64");
    if (typeof imageBase64Str === "string" && imageBase64Str.trim()) {
      raw.imageBase64 = imageBase64Str.trim();
    }

    // kalau ada file, convert ke base64
    if (file) {
      const MAX_BYTES = 6 * 1024 * 1024; // 6MB biar aman
      if (file.size > MAX_BYTES) {
        return {
          mode: "formdata" as const,
          raw,
          fileTooLarge: { size: file.size, max: MAX_BYTES, name: file.name, type: file.type },
        };
      }

      const ab = await file.arrayBuffer();
      const base64 = bufferToBase64(ab);
      const ext = extFromMime(file.type);

      // simpan dengan prefix data url supaya panjang & jelas mimetype
      raw.imageBase64 = `data:image/${ext};base64,${base64}`;
      raw.__fileMeta = { name: file.name, type: file.type, size: file.size };
    }

    return { mode: "formdata" as const, raw };
  }

  // fallback: coba json (kalau text/plain dsb)
  const raw = await req.json().catch(() => null);
  return { mode: "unknown" as const, raw };
}

export async function POST(req: Request) {
  try {
    const parsedBody = await parseRequestBody(req);

    // handle file kebesaran
    if ((parsedBody as any).fileTooLarge) {
      return jsonError(
        "File terlalu besar (maks 6MB). Kompres / kecilkan dulu.",
        { detail: (parsedBody as any).fileTooLarge },
        413
      );
    }

    const { mode, raw } = parsedBody as { mode: string; raw: any };

    if (!raw) {
      return jsonError("Body kosong / tidak terbaca", { mode }, 400);
    }

    // normalisasi key yang sering beda
    const body = {
      email: raw.email ?? raw.to ?? raw.customerEmail,
      category: normalizeCategory(raw.category ?? raw.kategori ?? raw.type),
      imageBase64: raw.imageBase64 ?? raw.image_base64,
    };

    // category wajib valid
    if (!body.category) {
      return jsonError(
        "Kategori tidak valid",
        {
          mode,
          receivedCategory: raw.category ?? raw.kategori ?? raw.type,
          expected: ["KAOS_KEMEJA", "MUKENA"],
        },
        400
      );
    }

    // validasi final pakai schema kamu
    const ok = CreateOrderSchema.safeParse(body);
    if (!ok.success) {
      return jsonError(
        "Input tidak valid",
        {
          mode,
          issues: ok.error.issues,
          receivedKeys: Object.keys(raw || {}),
          receivedNormalized: body,
          fileMeta: raw.__fileMeta,
          fileKeyUsed: raw.__fileKey,
          hint: "Frontend wajib kirim email + category + foto (file upload atau imageBase64).",
        },
        400
      );
    }

    const { email, category, imageBase64 } = ok.data;

    const redis = getRedis();
    const orderId = `ORD-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`.toUpperCase();

    await redis.hset(orderKey(orderId), {
      status: "CREATED",
      email,
      category,
      imageBase64,
      createdAt: new Date().toISOString(),
      sourceMode: mode,
    });

    return NextResponse.json({ ok: true, orderId });
  } catch (e: any) {
    console.error("[create-order] error:", e);
    return NextResponse.json(
      { ok: false, error: "Server error", detail: String(e?.message || e) },
      { status: 500 }
    );
  }
}
