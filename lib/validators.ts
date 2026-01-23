import { z } from "zod";

export const CreateOrderSchema = z.object({
  email: z.string().email(),
  category: z.enum(["KAOS_KEMEJA", "MUKENA"]),
  // image kita terima base64 dari frontend (simple dulu)
  imageBase64: z.string().min(50),
});
