import { bookingLink } from "./public-navigation";

export const metrikaOrigin = "https://rublevka34.com";
export const metrikaCounterHeader = "x-rublevka-metrika-counter";
export const metrikaUtmHeader = "x-rublevka-metrika-utm";

export function metrikaCommercialGoal(target: URL) {
  if (target.protocol === "tel:" && target.pathname) return "phone_click";
  if (target.origin === metrikaOrigin && !target.username && !target.password &&
      [bookingLink.href, bookingLink.href + "/"].includes(target.pathname)) return "booking_click";
}

type Environment = Record<string, string | undefined>;

// Routes which may display visitor data stay out of analytics.
const publicPaths = new Set([
  "/", "/karta", "/meropriyatiya", "/blog", "/partnery", "/dop-uslugi", "/pravila",
  "/prozhivanie", "/besedki", "/banketnye-zaly", "/banya", "/uslugi", "/galereya", "/kontakty",
  "/prozhivanie/room", "/prozhivanie/cottage", "/prozhivanie/bedrooms", "/prozhivanie/family",
  "/prozhivanie/modular", "/prozhivanie/dom-banya", "/banketnye-zaly/large-hall",
  "/banketnye-zaly/small-hall", "/banya/steam-room", "/banya/house-and-yard",
]);
const publicDetail = /^\/(?:blog|meropriyatiya\/event)\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const publicService = /^\/dop-uslugi\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

const utmKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"] as const;
type UtmKey = (typeof utmKeys)[number];
export type MetrikaUtmValues = Partial<Record<UtmKey, readonly string[]>>;
const defaultUtmValues: MetrikaUtmValues = {
  utm_source: ["yandex", "direct", "yandex_direct", "google", "google_ads", "vk", "vk_ads",
    "telegram", "newsletter", "mail", "bing", "partner", "yandex_maps", "2gis"],
  utm_medium: ["cpc", "ppc", "cpm", "cpa", "display", "banner", "paid_social", "social", "email",
    "referral", "organic", "retargeting"],
};
const publicCode = /^[a-z\d][a-z\d_-]{0,63}$/i;

function isUtmKey(key: string): key is UtmKey {
  return utmKeys.some((name) => name === key);
}

export function readMetrikaUtmValues(value: string | null | undefined): MetrikaUtmValues {
  if (!value || value.length > 4096) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const values: MetrikaUtmValues = {};
    for (const [key, list] of Object.entries(parsed)) {
      if (!isUtmKey(key) || !Array.isArray(list) ||
          !list.every((item) => typeof item === "string" && publicCode.test(item))) return {};
      values[key] = [...new Set<string>(list)];
    }
    return values;
  } catch {
    return {};
  }
}

export function metrikaAdvertisingSearch(search: string, approved: MetrikaUtmValues = {}) {
  if (!search) return "";
  if (search.length < 2 || search.length > 512 || search[0] !== "?") return;
  const clean = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(search)) {
    if (clean.has(key)) return;
    if (key === "yclid") {
      if (!/^[1-9]\d{15,19}$/.test(value) || (value.length === 20 && value > "18446744073709551615")) return;
    } else if (!isUtmKey(key) || !publicCode.test(value) ||
        (!defaultUtmValues[key]?.includes(value) && !approved[key]?.includes(value))) {
      return;
    }
    clean.append(key, value);
  }
  // The tag can also read the actual address. Reject alternate encodings and
  // malformed or empty pairs rather than relying on URLSearchParams to clean them.
  if ("?" + clean.toString() === search) return search;
}

export function isMetrikaPath(pathname: string, search: string, approved?: MetrikaUtmValues) {
  return (publicPaths.has(pathname) || isMetrikaDetail(pathname)) &&
    metrikaAdvertisingSearch(search, approved) !== undefined;
}

export function metrikaReferrer(value: string, approved?: MetrikaUtmValues) {
  if (!value) return "";
  if (!URL.canParse(value)) return;
  const referrer = new URL(value);
  if (referrer.origin === metrikaOrigin) {
    if (!referrer.hash && isMetrikaPath(referrer.pathname, referrer.search, approved)) {
      return referrer.origin + referrer.pathname;
    }
    return;
  }
  // Referrer paths are unsafe even when omitted from the explicit hit: the tag
  // can read document.referrer, so only an already origin-only value is accepted.
  if ((referrer.protocol === "https:" || referrer.protocol === "http:") &&
      value === referrer.origin + "/" && /\.[a-z][a-z\d-]+$/i.test(referrer.hostname) &&
      !/\d{7}/.test(referrer.hostname)) return referrer.origin + "/";
}

export function isMetrikaDetail(pathname: string) {
  return publicService.test(pathname) || (publicDetail.test(pathname) && !/\d{7}/.test(pathname));
}

export function isMetrikaCookie(name: string) {
  return /^_ym_[a-z\d_]+$/i.test(name) || name === "gdpr";
}

export function metrikaCounterForHost(host: string, env: Environment = process.env) {
  if (host !== "rublevka34.com" || env.METRIKA_ENABLED !== "true" ||
      ![metrikaOrigin, metrikaOrigin + "/"].includes(env.SITE_URL ?? "")) return undefined;
  return readMetrikaCounterId(env.METRIKA_COUNTER_ID);
}

export function readMetrikaCounterId(value: string | null | undefined) {
  if (!value || !/^[1-9]\d{0,14}$/.test(value)) return undefined;
  return Number(value);
}
