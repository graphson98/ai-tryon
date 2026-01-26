import { z } from "zod";

export const CreateOrderSchema = z.object({
  email: z.string().email(),
  category: z.enum(["KAOS_KEMEJA", "MUKENA"]),
  garmentImageUrl: z.string().url(),
});
