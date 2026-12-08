import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

export const adminSearchSchema = z.object({
  chapter: z.string().optional(),
  status: z.string().optional(),
  q: z.string().optional(),
  event: z.string().optional(),
});

export const validateAdminSearch = zodValidator(adminSearchSchema);
