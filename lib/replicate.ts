import Replicate from "replicate";

type TryOnInput = {
  garment_image_url: string;
  category: "KAOS_KEMEJA" | "MUKENA";
};

let _client: Replicate | null = null;

function getClient() {
  if (_client) return _client;

  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("Missing REPLICATE_API_TOKEN");

  _client = new Replicate({ auth: token });
  return _client;
}

function getVersionIdFromEnv() {
  const model = process.env.REPLICATE_MODEL_TRYON;
  if (!model) throw new Error("Missing REPLICATE_MODEL_TRYON");

  // kamu boleh isi REPLICATE_MODEL_TRYON:
  // - "owner/model:versionId"
  // - atau langsung "versionId"
  return model.includes(":") ? model.split(":")[1] : model;
}

export async function runTryOn(input: TryOnInput) {
  const replicate = getClient();
  const version = getVersionIdFromEnv();

  const prediction = await replicate.predictions.create({
    version,
    input: {
      garment_image: input.garment_image_url,
      category: input.category,
      // tambahin parameter lain sesuai model yang kamu pilih
    },
  });

  return prediction;
}

export async function getPrediction(id: string) {
  const replicate = getClient();
  return replicate.predictions.get(id);
}
