import Replicate from "replicate";

export const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN!,
});

type TryOnInput = {
  garment_image_url: string;
  category: "KAOS_KEMEJA" | "MUKENA";
  seed?: number;
  quality?: "PREVIEW" | "HD";
};

function getTryOnVersionId() {
  const v =
    process.env.REPLICATE_TRYON_MODEL ||
    process.env.REPLICATE_TRYON_VERSION;

  if (!v) throw new Error("REPLICATE_TRYON_MODEL_VERSION");

  // kalau format "owner/model:version"
  if (v.includes(":")) return v.split(":")[1];

  // kalau langsung version_id
  return v;
}

export async function createTryOnPrediction(input: TryOnInput) {
  const version = getTryOnVersionId();

  // Catatan: schema input tergantung model kamu.
  // Aku pakai yang paling “aman” sesuai pattern sebelumnya: garment_image + category.
  const prediction = await replicate.predictions.create({
    version,
    input: {
      garment_image: input.garment_image_url,
      category: input.category,
      seed: input.seed ?? Math.floor(Math.random() * 1_000_000),
      // kalau model kamu punya setting kualitas/resolusi, taruh di sini:
      // quality: input.quality === "HD" ? "high" : "low",
    },
  });

  return prediction;
}

export async function getPrediction(id: string) {
  return await replicate.predictions.get(id);
}
