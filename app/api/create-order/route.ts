import { NextResponse } from "next/server";
import { CreateOrderSchema } from "@/lib/validators";
import { getRedis, orderKey } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Biar errornya rapi & kebaca
function jsonError(message: string, extra?: any, status = 400) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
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
  // Node runtime aman pakai Buffer
  return Buffer.from(buffer).toString("base64");
}

async function readBodySmart(req: Request): Promise<{
  mode: "json" | "formdata";
  raw: any;
}> {
  // 1) coba JSON dulu
  try {
    const j = await req.json();
    return { mode: "json", raw: j };
  } catch {
    // 2) kalau bukan JSON, coba form-data
    const fd = await req.formData();
    const obj: any = {};

    for (const [k, v] of fd.entries()) {
      // kalau string, simpan string
      if (typeof v === "string") obj[k] = v;
    }

    // coba ambil file dari beberapa kemungkinan key
    const fileKeys = ["file", "image", "photo", "pakaian", "garment"];
    let file: File | null = null;

    for (const key of fileKeys) {
      const maybe = fd.get(key);
      if (maybe && typeof maybe !== "string") {
        file = maybe as File;
        obj.__fileKey = key;
        break;
      }
    }

    // kalau user sudah kirim imageBase64 via formdata
    const imageBase64Str = fd.get("imageBase64");
    if (typeof imageBase64Str === "string" && imageBase64Str.trim()) {
      obj.imageBase64 = imageBase64Str.trim();
    }

    // kalau ada file, convert ke base64
    if (file) {
      // Safety limit biar ga kejadian 413 / kebesaran
      // (bisa kamu naikin kalau perlu)
      const MAX_BYTES = 4 * 1024 * 1024; // 4MB
      if (file.size > MAX_BYTES) {
        throw Object.assign(new Error("FILE_TOO_LARGE"), {
          code: "FILE_TOO_LARGE",
          size: file.size,
          max: MAX_BYTES,
          name: file.name,
          type: file.type,
        });
      }

      const ab = await file.arrayBuffer();
      const base64 = bufferToBase64(ab);
      const ext = extFromMime(file.type);

      // Simpan dengan prefix data URL biar jelas mimetype-nya (opsional)
      obj.imageBase64 = `data:image/${ext};base64,${base64}`;
      obj.__fileMeta = {
        name: file.name,
        type: file.type,
        size: file.size,
      };
    }

    return { mode: "formdata", raw: obj };
  }
}

export async function POST(req: Request) {
  try {
    const { mode, raw } = await readBodySmart(req);

    // Normalisasi key yang sering beda-beda di frontend
    // (biar schema kamu tetap kepake)
    const body = {
      email: raw.email ?? raw.to,
      category: raw.category ?? raw.kategori ?? raw.type,
      imageBase64: raw.imageBase64 ?? raw.image_base64,
    };

    // Validasi pakai schema kamu
    const parsed = CreateOrderSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(
        "Input tidak valid",
        {
          mode,
          issues: parsed.error.issues,
          receivedKeys: Object.keys(raw || {}),
          receivedNormalized: body,
          hint:
            "Pastikan frontend mengirim email, category, dan imageBase64 (atau kirim file via FormData key: file/image/photo/pakaian).",
          fileMeta: raw.__fileMeta,
          fileKeyUsed: raw.__fileKey,
        },
        400
      );
    }

    const { email, category, imageBase64 } = parsed.data;

    // Pastikan imageBase64 ada & bukan kosong
    if (!imageBase64 || String(imageBase64).trim().length < 20) {
      return jsonError("imageBase64 kosong / tidak terbaca", { mode }, 400);
    }

    const redis = getRedis();
    const orderId = `ORD-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2, 8)}`.toUpperCase();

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
    // Khusus file kebesaran
    if (e?.code === "FILE_TOO_LARGE" || e?.message === "FILE_TOO_LARGE") {
      return jsonError(
        "File terlalu besar (maks 4MB). Kompres / kecilkan dulu.",
        { detail: { size: e.size, max: e.max, name: e.name, type: e.type } },
        413
      );
    }

    console.error("[create-order] error:", e);
    return NextResponse.json(
      {
        ok: false,
        error: "Server error",
        detail: String(e?.message || e),
      },
      { status: 500 }
    );
  }
}
