import { z } from "zod";
import { assistantKnowledge } from "./assistant-knowledge";

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/u);
const optionalPhoto = z.union([id, z.literal("")]);
const price = z.string().trim().regex(/^(?:\d{1,9}(?:[.,]\d{1,2})?)?$/u);
const service = z.strictObject({
  id,
  name: z.string().trim().max(120),
  description: z.string().trim().max(8000),
  assistantKnowledge,
  price,
  priceNote: z.string().trim().max(160),
  gallery: z.array(id).max(24).refine((photos) => new Set(photos).size === photos.length),
  visible: z.boolean(),
});
const category = z.strictObject({
  id,
  name: z.string().trim().max(120),
  photo: optionalPhoto,
  visible: z.boolean(),
  services: z.array(service).max(100),
});

export const extraServicesSchema = z.strictObject({
  photo: optionalPhoto,
  assistantKnowledge,
  categories: z.array(category).max(50),
});

export type ExtraServicesDocument = z.infer<typeof extraServicesSchema>;
export type ExtraServicesCategory = z.infer<typeof category>;
export type ExtraService = z.infer<typeof service>;

export function isPublishedExtraServicesCategory(category: ExtraServicesCategory) {
  return category.visible && category.services.some(({ visible }) => visible);
}
