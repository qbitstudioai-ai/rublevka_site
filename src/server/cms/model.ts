import { parsePublishedSeason, type PublishedSeasonSettings } from "../../../events-original/lib/shared/season";
import { partnersSchema, visibleDirections, type PartnersDocument } from "./partners";
import { searchOverridesSchema } from "./search-schema";
import { extraServicesKey } from "@/content/extra-services";
import { extraServicesSchema, type ExtraServicesDocument } from "./extra-services";
import type { SearchOverrides } from "../../../events-original/lib/shared/search-metadata";
import { z } from "zod";
import type { GuideItem, GuidePage } from "@/content/guest-guide";
import { seasonBannerSections, type SeasonMedia } from "@/content/season-media";
import { seasons } from "../../../events-original/lib/shared/season";
import { guideBannerLimits } from "@/content/guide-banner";
import {
  eventsChapter,
  manifestoChapter,
  type EventsChapter,
  type ManifestoChapter,
  type PhotoChapter,
} from "@/content/home";
import { mediaCatalog, type MediaAsset } from "@/content/media";
import { sections, type SectionId } from "@/content/sections";
import { roomIds, roomLabels } from "@/content/stay-request";
import { assistantKnowledge } from "./assistant-knowledge";

const lodgingFieldLabels = {
  capacity: "Вместимость",
  standardCapacity: "Стандартная вместимость",
  maximumCapacity: "Максимальная вместимость",
  extraBeds: "Максимум дополнительных мест",
  extraBedPriceRub: "Стоимость дополнительного места",
  unitCount: "Количество объектов категории",
  adults: "Количество взрослых",
  children: "Количество детей",
  bedrooms: "Количество спален",
  beds: "Стандартные спальные места",
  amenities: "Удобства",
  restrictions: "Ограничения",
};

export const lodgingSchema = z.strictObject({
  capacity: z.number().int().min(1).max(100).optional(),
  standardCapacity: z.number().int().min(1).max(100).optional(),
  maximumCapacity: z.number().int().min(1).max(100).optional(),
  extraBeds: z.number().int().min(0).max(100).optional(),
  extraBedPriceRub: z.number().int().min(0).max(1000000).optional(),
  unitCount: z.number().int().min(0).max(10000).optional(),
  adults: z.number().int().min(1).max(100).optional(),
  children: z.number().int().min(0).max(100).optional(),
  bedrooms: z.number().int().min(0).max(100).optional(),
  beds: z.number().int().min(0).max(100).optional(),
  amenities: z.string().trim().max(1000).optional(),
  restrictions: z.string().trim().max(1000).optional(),
}).superRefine(({ standardCapacity, maximumCapacity, extraBeds, extraBedPriceRub }, context) => {
  if (standardCapacity !== undefined && maximumCapacity !== undefined && standardCapacity > maximumCapacity) {
    context.addIssue({ code: "custom", path: ["maximumCapacity"],
      message: "Максимальная вместимость должна быть не меньше стандартной." });
  }
  if (extraBeds !== undefined && maximumCapacity !== undefined &&
      (standardCapacity !== undefined ? standardCapacity + extraBeds !== maximumCapacity : extraBeds >= maximumCapacity)) {
    context.addIssue({ code: "custom", path: ["extraBeds"],
      message: "Дополнительные места должны составлять разницу между максимальной и стандартной вместимостью." });
  }
  if (extraBeds === 0 && extraBedPriceRub !== undefined) {
    context.addIssue({ code: "custom", path: ["extraBedPriceRub"],
      message: "Оставьте стоимость пустой, если дополнительных мест нет." });
  }
});

export type CmsItem = Omit<GuideItem, "photo"> & {
  id: string;
  photo?: string;
  gallery?: string[];
  publicDescription?: string;
  visible: boolean;
  assistantKnowledge?: string;
  lodging?: z.infer<typeof lodgingSchema>;
  seo?: { title?: string; description?: string; indexable?: boolean };
};

function houseBathReady(item: CmsItem) {
  return Boolean(item.description && item.photo && item.lodging?.maximumCapacity);
}

export function isPublishedAccommodation(item: CmsItem) {
  if (!item.visible) return false;
  if (item.room === "dom-banya") return houseBathReady(item);
  return item.room !== "modular" || Boolean((item.publicDescription || item.description) && item.photo);
}

function assertLodgingCounts({ name, lodging }: CmsItem) {
  if (!lodging) return;
  const { standardCapacity, maximumCapacity, extraBeds, adults, children, beds } = lodging;
  const guestLimit = maximumCapacity ??
    (standardCapacity !== undefined && extraBeds !== undefined ? standardCapacity + extraBeds : undefined);
  const standardBedLimit = standardCapacity ??
    (maximumCapacity === undefined ? undefined : maximumCapacity - (extraBeds ?? 0));
  if (guestLimit !== undefined) {
    if (adults !== undefined && adults > guestLimit)
      throw new CmsError(`«${name}». Количество взрослых превышает предельную вместимость.`);
    if (children !== undefined && children > guestLimit)
      throw new CmsError(`«${name}». Количество детей превышает предельную вместимость.`);
    if (adults !== undefined && children !== undefined && adults + children > guestLimit)
      throw new CmsError(`«${name}». Количество взрослых и детей в сумме превышает предельную вместимость.`);
  }
  if (standardBedLimit !== undefined && beds !== undefined && beds > standardBedLimit)
    throw new CmsError(`«${name}». Стандартных спальных мест больше, чем гостей по указанной вместимости.`);
}
export type CmsGuide = Omit<GuidePage, "items" | "photo" | "gallery"> & {
  seo?: SearchOverrides;
  photo: string;
  items: CmsItem[];
  gallery?: string[];
  body?: string;
  banner?: { heading?: string; subtitle?: string };
  assistantKnowledge?: string;
  indexable: boolean;
};
export type CmsRequiredPhotoChapter = Omit<PhotoChapter, "photo"> & {
  photo: string;
  caption?: string;
};
export type CmsEventsChapter = Omit<EventsChapter, "photo"> & {
  photo?: string;
  caption?: string;
};
export type CmsPhotoChapter = CmsRequiredPhotoChapter | CmsEventsChapter;
export type CmsChapter = CmsPhotoChapter | ManifestoChapter;
export type CmsBook = {
  seo?: SearchOverrides;
  chapters: CmsChapter[];
  title: string;
  description: string;
  indexable: boolean;
};
const guestInformation = z.object({
  assistantKnowledge,
  restaurantAssistantKnowledge: assistantKnowledge,
  description: z.string().trim().max(3000).optional(),
  visitingTerms: z.string().trim().max(3000).optional(),
  stayRules: z.string().trim().max(3000).optional(),
  checkIn: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/).optional(),
  checkOut: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/).optional(),
  faq: z.array(z.object({
    question: z.string().trim().min(1).max(200),
    answer: z.string().trim().min(1).max(2000),
  })).max(40).optional(),
  restaurant: z.string().trim().max(3000).optional(),
});

export type CmsContacts = {
  mapSeo?: SearchOverrides;
  rulesSeo?: SearchOverrides;
  guestInformation?: z.infer<typeof guestInformation>;
  phone: string;
  email: string;
  location: string;
  address: string;
  latitude: number;
  longitude: number;
  socials: { name: string; url: string }[];
};
export type CmsMedia = MediaAsset & { name: string };
export type SiteKey = keyof SiteData;
export type CmsBlogSettings = {
  seo?: SearchOverrides;
  title: string; heading: string; subtitle: string; intro: string; signature: string;
  description: string; empty: string; photo: string; indexable: boolean;
};
export type SiteData = Record<SectionId, CmsGuide> & {
  book: CmsBook;
  partnery: PartnersDocument;
  blog: CmsBlogSettings;
  [extraServicesKey]: ExtraServicesDocument;
  contacts: CmsContacts;
  media: { items: CmsMedia[] };
};

export const guestContactSchema = z.strictObject({
  webEnabled: z.boolean(),
  telegramEnabled: z.boolean(),
  maxEnabled: z.boolean(),
  maxUrl: z.string().trim().max(512).refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.origin === "https://max.ru" && !url.username && !url.password && url.pathname !== "/";
    } catch {
      return false;
    }
  }),
}).refine(({ maxEnabled, maxUrl }) => !maxEnabled || Boolean(maxUrl));
export type GuestContactSettings = z.infer<typeof guestContactSchema>;

export type CmsDocumentData = SiteData & {
  season: PublishedSeasonSettings;
  "season-media": SeasonMedia;
  "guest-contact": GuestContactSettings;
};
export type CmsDocumentKey = keyof CmsDocumentData;

export class CmsError extends Error {}

export function assertPartnerDirections(before: PartnersDocument, after: PartnersDocument) {
  const directions = new Set(after.directions.map(({ id }) => id));
  const partners = new Set(after.directions.flatMap((direction) =>
    direction.partners.map(({ id }) => id)));
  const removed = before.directions.find((direction) =>
    !directions.has(direction.id) && direction.partners.some(({ id }) => !partners.has(id)));
  if (removed) {
    throw new CmsError(`Перенесите партнёров из направления «${removed.name}», сохраните их отдельное удаление или скройте направление.`);
  }
}

export function hasSiteKey(key: string): key is SiteKey {
  return (
    key === "book" ||
    key === "contacts" ||
    key === "media" ||
    key === "partnery" ||
    key === "blog" ||
    key === extraServicesKey ||
    Object.hasOwn(sections, key)
  );
}

const text = (limit: number) => z.string().trim().min(1).max(limit);
const optionalText = (limit: number) => z.string().trim().max(limit).optional();
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/u);
const seasonMediaSchema = z.partialRecord(
  z.enum([...Object.keys(seasonBannerSections), "map"]),
  z.partialRecord(z.enum(seasons), id),
);
const rooms = z.enum(roomIds);
const legacyRooms = ["room", "cottage", "bedrooms", "family"] as const;
const previousRooms = [...legacyRooms, "modular"] as const;
const confirmedLodging = {
  room: { standardCapacity: 2, maximumCapacity: 3, extraBeds: 1, unitCount: 4 },
  cottage: { standardCapacity: 2, maximumCapacity: 3, extraBeds: 1, unitCount: 1 },
  bedrooms: { standardCapacity: 4, maximumCapacity: 6, extraBeds: 2 },
  family: { standardCapacity: 6, maximumCapacity: 8, extraBeds: 2, unitCount: 2 },
};

function expandLegacyLodging(data: CmsGuide) {
  const hasRooms = (rooms: readonly string[]) => data.items.length === rooms.length &&
    rooms.every((room) => data.items.some((item) => item.id === room && item.room === room));
  if (hasRooms(legacyRooms)) {
    data.items = data.items.map((item) => ({
      ...item, lodging: {
        ...confirmedLodging[item.id as keyof typeof confirmedLodging],
        extraBedPriceRub: 1500,
        ...item.lodging,
      },
    }));
    data.items.push({ id: "modular", room: "modular", name: roomLabels.modular, description: "", visible: false });
  }
  if (hasRooms(previousRooms)) {
    data.items.push({
      id: "dom-banya", room: "dom-banya", name: roomLabels["dom-banya"], description: "", visible: false,
      lodging: { maximumCapacity: 10 },
    });
  }
}
const section = z.enum([
  "prozhivanie",
  "besedki",
  "banketnye-zaly",
  "banya",
  "uslugi",
  "galereya",
  "kontakty",
]);
const actions = {
  prozhivanie: "stay",
  besedki: "enquire",
  "banketnye-zaly": "enquire",
  banya: "enquire",
  uslugi: "enquire",
  galereya: "photos",
  kontakty: "map",
} as const;
const seo = {
  seo: searchOverridesSchema,
  title: text(140),
  description: text(320),
  indexable: z.boolean(),
};
const guideSchema = z.object({
  ...seo,
  heading: text(100),
  intro: text(1000),
  body: optionalText(12000),
  banner: z.object({
    heading: optionalText(guideBannerLimits.heading),
    subtitle: optionalText(guideBannerLimits.subtitle),
  }).optional(),
  assistantKnowledge,
  photo: id,
  caption: text(300),
  action: z.enum(["stay", "enquire", "map", "photos"]),
  section: text(100),
  items: z
    .array(
      z.object({
        id,
        name: text(120),
        description: z.string().trim().max(5000),
        detail: optionalText(1000),
        publicDescription: optionalText(12000),
        room: rooms.optional(),
        photo: id.optional(),
        gallery: z.array(id).max(250).optional(),
        visible: z.boolean(),
        assistantKnowledge,
        lodging: lodgingSchema.optional(),
        seo: z.object({
          title: optionalText(140),
          description: optionalText(320),
          indexable: z.boolean().optional(),
        }).optional(),
      }).refine((item) => item.room === "modular" || item.room === "dom-banya" || item.description.length > 0, {
        path: ["description"], message: "Заполните описание объекта.",
      }),
    )
    .max(100),
  gallery: z.array(id).max(250).optional(),
});

const requiredPhotoLayouts = ["opening", "index", "closing"] as const;
const layouts = ["opening", "events", "index", "closing", "manifesto"] as const;
const chapterHeading = { id, label: text(80), title: text(80) };
const bookSchema = z.object({
  ...seo,
  chapters: z
    .array(
      z.discriminatedUnion("layout", [
        z.object({
          ...chapterHeading,
          layout: z.enum(requiredPhotoLayouts),
          text: optionalText(180),
          photo: id,
          caption: optionalText(160),
          entries: z.array(z.object({ title: text(40), section })).max(4).optional(),
        }),
        z.object({
          ...chapterHeading,
          layout: z.literal("events"),
          text: text(180),
          photo: id.optional(),
          caption: optionalText(160),
        }),
        z.strictObject({
          ...chapterHeading,
          layout: z.literal("manifesto"),
          subtitle: text(140),
          paragraphs: z.array(text(350)).length(5),
          emphasis: text(100),
          closing: text(120),
          quote: text(200),
        }),
      ]),
    )
    .min(3)
    .max(layouts.length),
});

const socialHosts = [
  "t.me",
  "vk.com",
  "vk.ru",
  "max.ru",
  "ok.ru",
  "dzen.ru",
  "rutube.ru",
  "youtube.com",
];
const contactsSchema = z.object({
  mapSeo: searchOverridesSchema,
  rulesSeo: searchOverridesSchema,
  guestInformation: guestInformation.optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d() .-]{10,30}$/u)
    .refine((value) => /^(?:7|8)\d{10}$/u.test(value.replace(/\D/g, ""))),
  email: z.email().max(160),
  location: text(160),
  address: text(300),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  socials: z
    .array(
      z.object({
        name: text(60),
        url: z
          .url({ protocol: /^https$/ })
          .max(500)
          .refine((value) => {
            if (!URL.canParse(value)) return false;
            const url = new URL(value);
            return (
              !url.username &&
              !url.password &&
              !url.port &&
              socialHosts.includes(url.hostname.replace(/^www\./, "")) &&
              url.pathname !== "/"
            );
          }),
      }),
    )
    .max(10),
});

function mediaText(label: string, limit: number) {
  return z.string({ error: `Заполните поле «${label}».` }).trim()
    .min(1, `Заполните поле «${label}».`)
    .max(limit, `Сократите поле «${label}» до ${limit} символов.`);
}

const mediaSchema = z.object({
  items: z
    .array(
      z
        .object({
          id,
          name: mediaText("Название фотографии", 160),
          src: z.string().max(200),
          sourceUrl: z.string().max(800),
          alt: mediaText("Alt-текст", 300),
          description: mediaText("Описание фотографии", 1500),
          width: z.number().int().positive().max(12000),
          height: z.number().int().positive().max(12000),
          focalPoint: z.string().regex(/^(?:100|\d{1,2})% (?:100|\d{1,2})%$/),
        })
        .refine((item) => {
          const uploadedFile =
            /^\/cms-media\/[a-f0-9]{64}\.webp$/.test(item.src) &&
            item.sourceUrl === item.src;
          if (Object.hasOwn(mediaCatalog, item.id)) {
            const asset = mediaCatalog[item.id as keyof typeof mediaCatalog];
            const original =
              item.src === asset.src &&
              item.sourceUrl === asset.sourceUrl &&
              item.width === asset.width &&
              item.height === asset.height;
            return original || uploadedFile;
          }
          return /^upload-[a-f0-9]{64}$/.test(item.id) && uploadedFile;
        }, "Путь и размеры фотографии связаны с файлом из медиатеки."),
    )
      .max(1000, "В медиатеке допускается до 1000 фотографий."),
});

function unique(items: readonly string[]) {
  return new Set(items).size === items.length;
}

function normalizeLegacyBook(input: unknown) {
  if (!input || typeof input !== "object") return input;
  const candidate = structuredClone(input) as {
    chapters?: Array<Record<string, unknown>>;
  };
  const legacyLayouts = candidate.chapters?.map((chapter) => chapter.layout);
  const legacyLayoutKey = legacyLayouts?.join(",");
  if (
    legacyLayoutKey !== "opening,index,closing,manifesto" &&
    legacyLayoutKey !== "opening,index,closing"
  ) return candidate;
  const chapters = candidate.chapters;
  if (!chapters) return candidate;

  candidate.chapters = [
    chapters[0],
    structuredClone(eventsChapter),
    ...chapters.slice(1),
    ...(legacyLayoutKey === "opening,index,closing" ? [structuredClone(manifestoChapter)] : []),
  ].map((chapter, index) => ({ ...chapter, id: `chapter-${index + 1}` }));
  return candidate;
}

export function parseSiteData<K extends CmsDocumentKey>(
  key: K,
  input: unknown,
  { allowLegacyBook = true, allowLegacyLodging = true, validateLodgingCounts = false, publishing = false } = {},
): CmsDocumentData[K] {
  if (key === "guest-contact") {
    const result = guestContactSchema.safeParse(input);
    if (!result.success) throw new CmsError("Укажите ссылку на администратора в MAX.");
    return result.data as CmsDocumentData[K];
  }
  if (key === "season-media") {
    const result = seasonMediaSchema.safeParse(input);
    if (!result.success) throw new CmsError("Проверьте разделы, сезоны и изображения.");
    return result.data as CmsDocumentData[K];
  }
  if (key === "season") {
    const settings = parsePublishedSeason(input);
    if (!settings) throw new CmsError("Выберите допустимый режим оформления и сезон.");
    return settings as CmsDocumentData[K];
  }
  if (key === extraServicesKey) {
    const result = extraServicesSchema.safeParse(input);
    if (!result.success) {
      if (result.error.issues.some(({ path }) => path.at(-1) === "price")) {
        throw new CmsError("Укажите цену цифрами, например 2500 или 2500,50.");
      }
      throw new CmsError("Проверьте длину полей и фотографии тематик и услуг.");
    }
    const { categories } = result.data;
    if (!unique(categories.map(({ id }) => id)) ||
      categories.some(({ services }) => !unique(services.map(({ id }) => id)))) {
      throw new CmsError("Идентификаторы тематик и услуг должны быть уникальными.");
    }
    if (publishing) {
      const visible = categories.filter(({ visible }) => visible);
      if (!unique(visible.map(({ name }) => name.toLocaleLowerCase("ru")))) {
        throw new CmsError("Названия опубликованных тематик должны различаться.");
      }
      for (const [index, category] of visible.entries()) {
        if (!category.name) throw new CmsError(`Укажите название тематики №${index + 1}.`);
        for (const [position, service] of category.services.entries()) {
          if (!service.visible) continue;
          if (!service.name || !service.description || !service.price || !service.priceNote) {
            const name = service.name ? `«${service.name}»` : `№${position + 1}`;
            throw new CmsError(`Заполните название, описание, цену и комментарий к цене услуги ${name} в тематике «${category.name}».`);
          }
        }
      }
    }
    return result.data as CmsDocumentData[K];
  }
  if (key === "blog") {
    const result = z.strictObject({
      seo: searchOverridesSchema,
      title: text(160), heading: text(180), subtitle: text(300), intro: text(8000),
      signature: text(300), description: text(500), empty: text(800), photo: z.string().max(100),
      indexable: z.boolean(),
    }).safeParse(input);
    if (!result.success) throw new CmsError("Проверьте настройки блога и длину полей.");
    return result.data as CmsDocumentData[K];
  }
  if (key === "partnery") {
    const result = partnersSchema.safeParse(input);
    if (!result.success) {
      throw new CmsError(result.error.issues.map(({ path, message }) =>
        `${path.join(" / ")}: ${message}`).join(" "));
    }
    const data = result.data;
    const partners = data.directions.flatMap((direction) => direction.partners);
    const allIds = [...data.directions, ...partners].map(({ id }) => id);
    if (!unique(allIds)) throw new CmsError("Внутренние идентификаторы направлений и партнёров должны быть уникальны.");
    if (publishing) {
      for (const direction of visibleDirections(data)) {
        const incomplete = direction.partners.find(({ phone, website }) => !phone && !website);
        if (incomplete) throw new CmsError(`Укажите телефон или адрес сайта партнёра «${incomplete.name}».`);
      }
    }
    return data as CmsDocumentData[K];
  }
  if (key === "contacts") {
    const result = contactsSchema.safeParse(input);
    if (!result.success)
      throw new CmsError(
        "Проверьте телефон, адрес, почту, координаты и официальные HTTPS-ссылки.",
      );
    return result.data as CmsDocumentData[K];
  }
  if (key === "media") {
    const result = mediaSchema.safeParse(input);
    if (!result.success) {
      const items = (input as { items?: unknown } | null)?.items;
      const messages = result.error.issues.map((issue) => {
        const [, index, field] = issue.path;
        if (typeof index !== "number") return issue.code === "too_big"
          ? issue.message : "Не удалось прочитать список фотографий медиатеки.";
        const name = Array.isArray(items) ? items[index]?.name : undefined;
        const photo = `Фотография №${index + 1}${typeof name === "string" && name.trim() ? ` «${name.trim().slice(0, 160)}»` : ""}.`;
        if (field === "name" || field === "alt" || field === "description")
          return `${photo} ${issue.message}`;
        const invalid = { id: "идентификатор", src: "путь к файлу", sourceUrl: "адрес источника",
          width: "ширина", height: "высота", focalPoint: "точка фокуса" };
        const detail = typeof field === "string" && Object.hasOwn(invalid, field)
          ? `Некорректное значение поля «${invalid[field as keyof typeof invalid]}».`
          : "Данные фотографии не соответствуют файлу медиатеки.";
        return `${photo} ${detail} Выберите файл повторно.`;
      });
      throw new CmsError(messages.join(" "));
    }
    const positions = new Map<string, number>();
    for (const [index, item] of result.data.items.entries()) {
      const first = positions.get(item.id);
      if (first !== undefined) throw new CmsError(
        `Фотография №${index + 1} «${item.name}» повторяет идентификатор фотографии №${first + 1}. Проверьте записи в медиатеке.`,
      );
      positions.set(item.id, index);
    }
    return result.data as CmsDocumentData[K];
  }
  if (key === "book") {
    const result = bookSchema.safeParse(allowLegacyBook ? normalizeLegacyBook(input) : input);
    if (
      !result.success ||
      result.data.chapters.length !== layouts.length ||
      result.data.chapters.some(
        (chapter, index) =>
          chapter.id !== `chapter-${index + 1}` ||
          chapter.layout !== layouts[index] ||
          (chapter.layout === "index"
            ? chapter.entries?.length !== 4 ||
              !unique(chapter.entries.map((entry) => entry.section))
            : chapter.layout !== "manifesto" &&
              !!(chapter as { entries?: unknown[] }).entries?.length) ||
          (index === 0 && chapter.title.length > 22),
      )
    ) {
      throw new CmsError(
        "Проверьте пять глав, их текст, ссылки и поля SEO. Глава на обложке допускает до 22 символов.",
      );
    }
    return result.data as CmsDocumentData[K];
  }

  const result = guideSchema.safeParse(input);
  if (key === "prozhivanie" && !result.success) {
    const items = (input as { items?: unknown } | null)?.items;
    const messages = result.error.issues.flatMap((issue) => {
      const [, index, group, field] = issue.path;
      if (group !== "lodging" || typeof index !== "number") return [];
      const name = Array.isArray(items) ? items[index]?.name : undefined;
      const label = typeof name === "string" ? `«${name.slice(0, 120)}»` : `Карточка №${index + 1}`;
      return [`${label}. ${issue.code === "custom" ? issue.message
        : `Проверьте поле «${lodgingFieldLabels[field as keyof typeof lodgingFieldLabels] ?? "Параметры размещения"}».`}`];
    });
    if (messages.length) throw new CmsError(messages.join(" "));
  }
  if (!result.success || result.data.action !== actions[key as SectionId]) {
    throw new CmsError(
      "Проверьте текст, фото и заполненность заголовка и описания SEO.",
    );
  }
  const data = result.data;
  if (
    !unique(data.items.map((item) => item.id)) ||
    (data.gallery && !unique(data.gallery)) ||
    data.items.some(({ gallery }) => gallery && !unique(gallery))
  ) {
    throw new CmsError(
      "Идентификаторы объектов и фотографии галереи должны быть уникальными.",
    );
  }
  if (key === "prozhivanie") {
    if (allowLegacyLodging) expandLegacyLodging(data);
    if (
      data.items.length !== roomIds.length ||
      roomIds.some(
        (room) =>
          !data.items.some((item) => item.id === room && item.room === room),
      )
    ) {
      throw new CmsError(
        "Сохраните все категории проживания и их исходные идентификаторы.",
      );
    }
    if (validateLodgingCounts) data.items.forEach(assertLodgingCounts);
    if (publishing && data.items.some((item) => item.room === "dom-banya" && item.visible && !houseBathReady(item))) {
      throw new CmsError("Для публикации дома-бани заполните краткое описание, главное фото и максимальную вместимость.");
    }
  } else if (data.items.some((item) => item.room)) {
    throw new CmsError(
      "Категории бронирования разрешены только на странице проживания.",
    );
  }
  return data as CmsDocumentData[K];
}

export function photoReferences(key: SiteKey, data: SiteData[SiteKey]) {
  if (key === extraServicesKey) {
    const { photo, categories } = data as ExtraServicesDocument;
    return [photo, ...categories.flatMap((category) => [
      category.photo, ...category.services.flatMap(({ gallery }) => gallery),
    ])].filter(Boolean);
  }
  if (key === "book")
    return (data as CmsBook).chapters.flatMap((chapter) =>
      chapter.layout !== "manifesto" && chapter.photo ? [chapter.photo] : [],
    );
  if (key === "contacts" || key === "media") return [];
  if (key === "blog") {
    const { photo } = data as CmsBlogSettings;
    return photo ? [photo] : [];
  }
  if (key === "partnery") {
    const page = data as PartnersDocument;
    return [
      page.photo,
      ...page.directions.flatMap((direction) => [
        direction.photo,
        ...direction.partners.flatMap((partner) => partner.gallery ?? []),
      ]),
    ];
  }
  const guide = data as CmsGuide;
  return [
    guide.photo,
    ...(guide.gallery ?? []),
    ...guide.items.flatMap(({ photo, gallery }) => [...(photo ? [photo] : []), ...(gallery ?? [])]),
  ];
}
