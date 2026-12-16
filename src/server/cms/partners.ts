import { z } from "zod";
import { searchOverridesSchema } from "./search-schema";

export const partnersPath = "/partnery";
export const partnersTitle = "Партнёры";
export const emptyPartnersText =
  "Совсем скоро здесь появятся наши партнёры — талантливые мастера, которые помогают создавать незабываемые истории на Рублевке.";

export const partnerLimits = {
  name: 160, phone: 40, contact: 160, website: 1000, description: 2000,
  heading: 100, subtitle: 180, intro: 3000, directionName: 120, directionDescription: 1000,
};

export function partnerPhoneHref(phone: string) {
  if (!/^\+?[\d ()-]+$/u.test(phone)) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (phone.startsWith("+") && /^[1-9]\d{6,14}$/u.test(digits)) return "tel:+" + digits;
  if (/^[78]\d{10}$/u.test(digits)) return "tel:+7" + digits.slice(1);
  if (/^\d{10}$/u.test(digits)) return "tel:+7" + digits;
  return undefined;
}

export function partnerWebsiteHref(website: string) {
  if (!/^https?:\/\/[^\s\\]+$/iu.test(website)) return undefined;
  try {
    const url = new URL(website);
    return url.username || url.password ? undefined : url.href;
  } catch {
    return undefined;
  }
}

const required = (limit: number, message: string) => z.string().trim().min(1, message).max(limit);
const optional = (limit: number) => z.string().trim().max(limit);
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/u, "Проверьте внутренний идентификатор.");
const partnerSchema = z.strictObject({
  id,
  name: required(partnerLimits.name, "Укажите наименование партнёра."),
  phone: optional(partnerLimits.phone)
    .refine((value) => !value || partnerPhoneHref(value), "Введите телефон с кодом города или страны."),
  contact: optional(partnerLimits.contact),
  website: optional(partnerLimits.website)
    .refine((value) => !value || partnerWebsiteHref(value), "Введите адрес сайта с http:// или https://."),
  description: optional(partnerLimits.description),
  gallery: z.array(id)
    .refine((photos) => new Set(photos).size === photos.length, "Фотографии партнёра не должны повторяться.")
    .optional(),
  visible: z.boolean(),
});
const directionSchema = z.strictObject({
  id,
  name: required(partnerLimits.directionName, "Укажите название направления."),
  description: optional(partnerLimits.directionDescription),
  photo: id,
  visible: z.boolean(),
  partners: z.array(partnerSchema),
});
export const partnersSchema = z.strictObject({
  seo: searchOverridesSchema,
  title: required(140, "Укажите SEO-заголовок."),
  description: required(320, "Укажите SEO-описание."),
  indexable: z.boolean(),
  heading: required(partnerLimits.heading, "Укажите заголовок баннера."),
  subtitle: required(partnerLimits.subtitle, "Укажите подзаголовок баннера."),
  intro: required(partnerLimits.intro, "Заполните вступительное описание."),
  photo: id,
  directions: z.array(directionSchema),
});

export type PartnersDocument = z.infer<typeof partnersSchema>;
export type PartnerDirection = z.infer<typeof directionSchema>;
export type Partner = z.infer<typeof partnerSchema>;

export function visibleDirections(document: PartnersDocument) {
  return document.directions.flatMap((direction) => {
    if (!direction.visible) return [];
    const partners = direction.partners.filter((partner) => partner.visible);
    return partners.length ? [{ ...direction, partners }] : [];
  });
}
