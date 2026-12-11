import type { MediaAsset } from "@/content/media";

export const blogPath = "/blog";
export const blogAdminPath = "/admin/site/blog";
export const blogLoginPath = "/admin/site/login?next=blog";
export const blogTitle = "Блог Рублевки";

export const blogDefaults = {
  title: "Записки Хозяйки",
  heading: "Записки Хозяйки",
  subtitle: "О жизни среди дубов, маленьких радостях и больших событиях",
  intro: "У каждого дня на Рублевке своя маленькая история. Здесь я делюсь своими мыслями, радостями, воспоминаниями и событиями, которые хочется сохранить. Возможно, в этих записках вы найдёте частичку собственной сказки.",
  signature: "С теплом, Хозяйка Рублевки",
  description: "Личный дневник о жизни среди дубов, маленьких радостях и больших событиях на Рублевке.",
  empty: "Здесь появятся первые записки Хозяйки.",
  photo: "",
  indexable: true,
};

const bannerSrc = "/images/rublevka/diary-banner.webp";
export const blogBanner = {
  id: "diary-banner", src: bannerSrc, sourceUrl: bannerSrc,
  alt: "Раскрытая записная книга и чашка чая на деревянном столе у дубовой рощи",
  description: "Иллюстрация для баннера дневника.", width: 1920, height: 640, focalPoint: "50% 58%",
} satisfies MediaAsset;

export function resolveBlogBanner(
  photo: string,
  catalog: Readonly<Record<string, MediaAsset>>,
  seasonal?: MediaAsset,
) {
  if (photo && Object.hasOwn(catalog, photo)) return { banner: catalog[photo], seasonal: false };
  return { banner: seasonal ?? blogBanner, seasonal: Boolean(seasonal) };
}

export type BlogInline = { text: string; bold?: boolean; italic?: boolean; href?: string };
export type BlogPhoto = { id: string; alt: string; caption: string };
export type BlogBlock =
  | { kind: "paragraph" | "heading"; text: BlogInline[] }
  | { kind: "list"; ordered: boolean; items: BlogInline[][] }
  | { kind: "photo"; photo: BlogPhoto };
export type BlogContent = {
  title: string;
  blocks: BlogBlock[];
  cover: BlogPhoto | null;
  gallery: BlogPhoto[];
  announcement: string;
  seoTitle: string;
  seoDescription: string;
  indexable: boolean;
};

export const emptyBlogContent: BlogContent = {
  title: "", blocks: [], cover: null, gallery: [], announcement: "", seoTitle: "", seoDescription: "", indexable: true,
};

export function safeBlogLink(value: string) {
  const href = value.trim();
  if (/[\s\\\u0000-\u001f\u007f]/u.test(href)) return undefined;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  try {
    const url = new URL(href);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Invalid URL. */ }
  return undefined;
}

const cyrillic = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
const latin = ["a", "b", "v", "g", "d", "e", "yo", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t", "u", "f", "kh", "ts", "ch", "sh", "shch", "", "y", "", "e", "yu", "ya"];

export function blogSlug(title: string) {
  return title.toLowerCase().replace(/[а-яё]/gu, (letter) => latin[cyrillic.indexOf(letter)])
    .normalize("NFKD").replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "").slice(0, 96).replace(/-$/u, "") || "zapiska";
}

export function blogExcerpt({ blocks, announcement }: Pick<BlogContent, "blocks" | "announcement">) {
  const text = announcement || blocks.flatMap((block) =>
    block.kind === "photo" ? [] : block.kind === "list"
      ? block.items.map((item) => item.map(({ text }) => text).join(""))
      : [block.text.map(({ text }) => text).join("")]).join(" ");
  const plain = text.replace(/\s+/gu, " ").trim();
  if (plain.length <= 280) return plain;
  const clipped = plain.slice(0, 281);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > 0 ? clipped.slice(0, boundary) : clipped.slice(0, 280)) + "…";
}

export function blogPhotos({ cover, gallery, blocks }: BlogContent) {
  return [...(cover ? [cover] : []), ...gallery, ...blocks.flatMap((block) => block.kind === "photo" ? [block.photo] : [])];
}

const readNumber = new Intl.NumberFormat("ru-RU");
const readPlural = new Intl.PluralRules("ru-RU");
const readLabels: Record<string, string> = { one: "прочтение", few: "прочтения", many: "прочтений" };

export function formatBlogReads(count: number) {
  return readNumber.format(count) + " " + (readLabels[readPlural.select(count)] ?? "прочтений");
}

const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "Europe/Moscow" });
export function formatBlogDate(date: string | Date) { return dateFormat.format(new Date(date)); }
