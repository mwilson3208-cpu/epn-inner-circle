import { z } from "zod";

export const adminSearchSchema = z.object({
  chapter: z.string().optional(),
  status: z.string().optional(),
  q: z.string().optional(),
  event: z.string().optional(),
});

// zod 4 schemas are Standard Schema validators, which TanStack Router accepts directly.
export const validateAdminSearch = adminSearchSchema;
