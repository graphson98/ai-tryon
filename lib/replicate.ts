import Replicate from "replicate";

export const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN!,
});

type TryOnInput = {
  garment_image_url: string;
  category: "KAOS_KEMEJA" | "MUKENA";
};

export async function runTryOn(input: TryOnInput) {
  // Ini placeholder input ya, tiap model berbeda schema.
  // Kita bikin wrapper supaya nanti ganti model tinggal ubah di sini.
  const model = process.env.REPLICATE_MODEL_TRYON!;
  const prediction = await replicate.predictions.create({
    version: model.includes(":") ? model.split(":")[1] : model, // aman-aman saja, nanti kamu set bener di env
    input: {
      garment_image: input.garment_image_url,
      category: input.category,
      // tambahin parameter lain sesuai model yang kamu pilih
    },
  });

  return prediction;
}
