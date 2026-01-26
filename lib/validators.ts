import { z } from "zod";

export const CreateOrderSchema = z.object({
  email: z.string().email(),
  category: z.enum(["KAOS_KEMEJA", "MUKENA"]),
  imageBase64: z.string().min(50), // base64 biasanya panjang
});
