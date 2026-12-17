import path from "node:path";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { cache } from "react";
import { APP_TIME_ZONE, isPastEvent, todayIso } from "../format";
import { isUploadRef, mediaUrl, UPLOAD_REF_PREFIX } from "../media";
import { complexAddress, complexName, complexRef, publishedImage, type ShareImage } from "../shared/published-metadata";
import { resolveUploadPath } from "./uploads";
import type { EventRow } from "./repo/events";

export const eventImageSize = cache(async (ref: string | null) => {
  if (!ref) return undefined;
  const filename = isUploadRef(ref) ? resolveUploadPath(ref.slice(UPLOAD_REF_PREFIX.length))
    : /^\/catalog\/[a-z\d][a-z\d._-]*\.(?:webp|png|jpe?g)$/iu.test(ref)
      ? path.join(process.cwd(), "public", ref) : null;
  if (!filename) return undefined;
  try {
    const { width, height } = await sharp(await readFile(filename)).metadata();
    return width && height ? { width, height } : undefined;
  } catch {
    return undefined;
  }
});

export const eventShareImage = cache(async (ref: string | null, title: string): Promise<ShareImage | undefined> => {
  const src = mediaUrl(ref);
  const dimensions = await eventImageSize(ref);
  return src && dimensions ? { src, ...dimensions, alt: `Афиша мероприятия «${title}»` } : undefined;
});

const timeOffset = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, timeZoneName: "longOffset" });
const isoDate = /^\d{4}-\d{2}-\d{2}$/u;
const hours = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

function localDate(date: string, time?: string | null) {
  if (!isoDate.test(date)) return undefined;
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return undefined;
  if (!time) return date;
  if (!hours.test(time)) return undefined;
  const wallTime = new Date(date + "T" + time + ":00Z");
  const offset = (at: Date) => timeOffset.formatToParts(at).find(({ type }) => type === "timeZoneName")?.value.slice(3) || "+00:00";
  const estimate = offset(wallTime);
  const actual = offset(new Date(date + "T" + time + ":00" + estimate));
  return date + "T" + time + ":00" + actual;
}

const confirmedEvents = new Map([
  ["festival-bannogo-iskusstva", "Фестиваль банного искусства"],
  ["lipovaya-svadba-v-stile-90-kh", "Липовая свадьба в стиле 90-х"],
  ["muzykalnoe-loto", "Музыкальное лото"],
  ["novogodnyaya-noch", "Новогодняя ночь"],
]);

export function publishedEventSchema(event: EventRow, origin: URL, url: string, photo?: ShareImage, today = todayIso()) {
  if (event.status !== "published" || event.seo_indexable !== 1) return undefined;
  // The public card closes by its start date. Suppress Event while its schedule still spans today.
  const closed = isPastEvent(event.event_date, today);
  const scheduleEnded = isPastEvent(event.end_date ?? event.event_date, today);
  if (closed !== scheduleEnded) return undefined;
  const location = event.location_text?.trim();
  const explicitVenue = /^(?:загородный комплекс\s+)?[«"]?рубл[её]вка[»"]?$/iu.test(location ?? "");
  const catalogVenue = confirmedEvents.get(event.slug) === event.title &&
    (!location || location === "Церемонии пара, йога, массаж, партнерские программы и не только. Все это на Рублевке");
  if (!explicitVenue && !catalogVenue) return undefined;
  const startDate = localDate(event.event_date, event.start_time);
  const endDate = event.end_date || event.end_time
    ? localDate(event.end_date ?? event.event_date, event.end_time) : undefined;
  if (!startDate || ((event.end_date || event.end_time) && !endDate) ||
      (endDate && endDate.slice(0, 10) < startDate.slice(0, 10)) ||
      (endDate?.includes("T") && endDate < startDate)) return undefined;
  const image = publishedImage(photo, origin);
  const description = event.short_description.trim() || event.long_description.trim();
  if (!event.title.trim() || !description || !image) return undefined;
  return {
    "@type": "Event", "@id": url + "#event", name: event.title, description, url,
    image: image.url, startDate, endDate,
    location: { ...complexRef(origin), name: complexName, address: complexAddress },
    organizer: complexRef(origin),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
  };
}
