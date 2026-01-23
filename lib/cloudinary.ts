import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
});

export async function uploadBase64Image(base64: string, folder: string) {
  // base64 harus "data:image/png;base64,...." atau "data:image/jpeg;base64,..."
  const res = await cloudinary.uploader.upload(base64, {
    folder,
    resource_type: "image",
  });
  return res.secure_url;
}
