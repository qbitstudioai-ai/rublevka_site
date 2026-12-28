export const metrikaOrigin = "https://rublevka34.com";
export const metrikaCounterHeader = "x-rublevka-metrika-counter";

type Environment = Record<string, string | undefined>;

// Keep support for arbitrary public parameters opt-in. Ticket and payment
// identifiers, form data in the query string, and unknown routes stay out.
const publicPaths = new Set([
  "/", "/karta", "/meropriyatiya", "/blog", "/partnery", "/dop-uslugi", "/pravila",
  "/prozhivanie", "/besedki", "/banketnye-zaly", "/banya", "/uslugi", "/galereya", "/kontakty",
  "/prozhivanie/room", "/prozhivanie/cottage", "/prozhivanie/bedrooms", "/prozhivanie/family",
  "/prozhivanie/modular", "/prozhivanie/dom-banya", "/banketnye-zaly/large-hall",
  "/banketnye-zaly/small-hall", "/banya/steam-room", "/banya/house-and-yard",
]);
const publicDetail = /^\/(?:blog|meropriyatiya\/event)\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const publicService = /^\/dop-uslugi\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function isMetrikaPath(pathname: string, search: string) {
  return !search && (publicPaths.has(pathname) || isMetrikaDetail(pathname));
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
