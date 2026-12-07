import { miniAppCardHref } from "@/content/miniapp";
import { territoryObjects } from "@/content/territory-map";
import { formatEventDate, formatRub } from "../../../events-original/lib/shared/format-core.mjs";
import { getSiteUrl } from "../site-url";
import type { Card, StoredCard, TelegramCardAction } from "./schema";

const segmenter = new Intl.Segmenter("ru", { granularity: "grapheme" });
const guests = new Intl.PluralRules("ru");
const guestForms = { one: "гость", few: "гостя", many: "гостей", other: "гостя", two: "гостя", zero: "гостей" };
const guestCount = (count: number) => `${count} ${guestForms[guests.select(count)]}`;

// Published catalog IDs matched to the named objects in docs/territory-map/objects.json.
const serviceMarkers = new Map([
  ["besedki-orange", "object-29"], ["besedki-green", "object-16"], ["besedki-beige", "object-18"],
  ["banketnye-zaly-small-hall", "object-21"], ["banketnye-zaly-large-hall", "object-22"],
]);

export function legacyCard({ title, url, photo }: Card): Card {
  return { title, url, ...(photo && { photo }) };
}

export function plainTelegramText(text: string) {
  // Telegram can detect links and bot commands even with parse_mode omitted.
  return text.replace(/\b(?:[a-z][a-z\d+.-]*:\/\/|(?:tg|mailto|javascript|tel|data):)[^\s<>"]+/gi, "[ссылка скрыта]")
    .replace(/(?<![\p{L}\p{N}])(?:(?:[\p{L}\p{N}._%+-]+@)?(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}|(?:\d{1,3}\.){3}\d{1,3}\b)(?::\d+)?(?:[/?#][^\s<>"]*)?/giu, "[ссылка скрыта]")
    .replace(/(?<![\p{L}\p{N}_/<])\/[a-z\d_]+(?:@[a-z\d_]+)?/giu, "[команда скрыта]")
    .replace(/(?<![\p{L}\p{N}])@[a-z\d_]{3,}/giu, "[ссылка скрыта]");
}

function shorten(text: string, limit: number) {
  if (text.length <= limit) return text;
  let end = 0;
  for (const { index, segment } of segmenter.segment(text)) {
    if (index + segment.length >= limit) break;
    end = index + segment.length;
  }
  return text.slice(0, end).trimEnd() + "…";
}

function singleLine(text: string) {
  return plainTelegramText(text).replace(/\s+/gu, " ").trim();
}

function action(kind: TelegramCardAction["kind"], href: string): TelegramCardAction | null {
  const path = miniAppCardHref(href, getSiteUrl().origin);
  return path ? { kind, path } : null;
}

function primaryTelegramAction(url: string): TelegramCardAction | null {
  const details = action("details", url);
  if (!details) return null;
  const [pathname] = details.path.split(/[?#]/, 1);
  if (pathname === "/miniapp/bronirovanie") return { ...details, kind: "dates" };
  if (pathname === "/miniapp/meropriyatiya") return { ...details, kind: "events" };
  if (pathname.startsWith("/miniapp/meropriyatiya/event/")) return { ...details, kind: "event" };
  return details;
}

type EventFacts = {
  startsOn: string; startsAt: string | null; endsOn: string; endsAt: string | null;
  priceKopecks: number; currency: string;
};

function eventFacts(event: EventFacts) {
  const dates = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(event.startsOn)) {
    const time = (value: string | null) => value && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
    const start = time(event.startsAt);
    const end = time(event.endsAt);
    const multipleDays = /^\d{4}-\d{2}-\d{2}$/.test(event.endsOn) && event.endsOn > event.startsOn;
    dates.push("📅 " + [formatEventDate(event.startsOn), start].filter(Boolean).join(" · ") + (
      multipleDays ? " — " + [formatEventDate(event.endsOn), end].filter(Boolean).join(" · ") : start && end ? "–" + end : ""
    ));
  }
  // The knowledge API also uses zero for an unspecified price.
  if (event.currency === "RUB" && Number.isSafeInteger(event.priceKopecks) && event.priceKopecks > 0) {
    dates.push("Участие · " + formatRub(event.priceKopecks));
  }
  return dates;
}

export function serviceTelegramCapacity(details: string | null) {
  const match = /^(до\s+)?([1-9]\d{0,3})\s+(?:гост(?:ь|я|ей)|человек(?:а)?)[.!]?$/iu.exec(details?.trim() ?? "");
  return match ? { count: Number(match[2]), maximum: Boolean(match[1]) } : null;
}

export function withTelegramCard(card: Card, info: {
  description?: string; capacity?: { count: number; maximum?: boolean } | null; service?: { id: string; section: string };
  detailsUrl?: string; datesUrl?: string; event?: EventFacts;
  lodging?: { standardCapacity: number | null; maximumCapacity: number | null; extraBedPriceRub: number | null };
} = {}): StoredCard {
  const cleanTitle = singleLine(card.title);
  const title = shorten(cleanTitle, 160);
  if (!title) return card;
  const description = singleLine(info.description ?? "");
  const service = info.service;
  const marker = service && territoryObjects.find(({ id, destination }) =>
    id === serviceMarkers.get(service.id) && destination === "/" + service.section);
  const capacity = info.capacity;
  const capacityLabel = capacity && (capacity.maximum ? `до ${capacity.count} гостей` : guestCount(capacity.count));
  const { standardCapacity = null, maximumCapacity = null, extraBedPriceRub = null } = info.lodging ?? {};
  const facts = [
    ...(capacityLabel ? [`Вместимость · ${capacityLabel}`] : []),
    ...(standardCapacity !== null ? [`Стандартное размещение — ${guestCount(standardCapacity)}.`] : []),
    ...(maximumCapacity !== null ? [`Максимальное размещение — ${guestCount(maximumCapacity)}.`] : []),
    ...(extraBedPriceRub !== null ? [`Дополнительное место — ${formatRub(extraBedPriceRub * 100)}/сутки.`] : []),
    ...(info.event ? eventFacts(info.event) : []),
    ...(marker ? [`Объект №${marker.number} на карте`] : []),
  ];
  const blocks = [title];
  if (description && description.toLocaleLowerCase("ru") !== cleanTitle.toLocaleLowerCase("ru")) {
    blocks.push(shorten(description, 650));
  }
  if (facts.length) blocks.push(facts.join("\n"));

  const primary = primaryTelegramAction(info.detailsUrl ?? card.url);
  const actions = [primary, info.datesUrl ? action("dates", info.datesUrl) : null,
    marker ? action("map", "/karta") : null, primary?.kind === "event" ? action("events", "/meropriyatiya") : null]
    .filter((entry): entry is TelegramCardAction => entry !== null);
  return { ...card, telegram: { text: blocks.join("\n\n"), titleLength: title.length, actions } };
}
