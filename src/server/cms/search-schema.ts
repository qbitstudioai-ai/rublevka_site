import { z } from "zod";

export const searchOverridesSchema = z.object({
  title: z.string().trim().max(160).optional(),
  description: z.string().trim().max(320).optional(),
  indexable: z.boolean().optional(),
}).optional();

export type SearchOverrides = z.infer<typeof searchOverridesSchema>;
