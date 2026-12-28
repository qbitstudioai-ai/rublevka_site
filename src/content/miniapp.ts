import { isObjectGuideSection, sectionIds } from "./sections";
import { roomLabels } from "./stay-request";
import { SLUG_PATTERN } from "../../events-original/lib/slug";

export const miniAppPath = "/miniapp";
export const rublevkaTelegramBotUrl = "https://t.me/Rublevka_Assistent_bot";
export const miniAppEventsPath = miniAppPath + "/meropriyatiya";
export const miniAppSections = [...sectionIds, "karta", "bronirovanie",
  "meropriyatiya", "partnery", "blog", "pravila", "privacy-policy", "soglashenie-ob-obrabotke-personalnyh-dannyh"] as const;

export function miniAppHref(href: string) {
  const [path] = href.split(/[?#]/, 1);
  if (path === "/") return miniAppPath + href.slice(1);
  const [, section, operation, id, ...rest] = path.split("/");
  const eventPage = section === "meropriyatiya" && rest.length === 0 && (
    (operation === "event" && SLUG_PATTERN.test(id ?? "")) ||
    (operation === "payment" && /^[\da-f-]{36}$/i.test(id ?? "")) ||
    (operation === "ticket" && /^[a-f0-9]{48}$/.test(id ?? ""))
  );
  const accommodationPage = section === "prozhivanie" && id === undefined &&
    operation !== undefined && Object.hasOwn(roomLabels, operation);
  const guideObjectPage = isObjectGuideSection(section) && id === undefined &&
    /^[a-z0-9][a-z0-9-]{0,79}$/u.test(operation ?? "");
  const notePage = section === "blog" && id === undefined && /^[a-z0-9-]{1,120}$/u.test(operation ?? "");
  const localPage = notePage || eventPage || accommodationPage || guideObjectPage ||
    miniAppSections.some((item) => path === "/" + item);
  return localPage ? miniAppPath + href : href;
}

export function miniAppCardHref(href: string, origin: string) {
  let url: URL;
  try { url = new URL(href, origin); }
  catch { return null; }
  if (url.origin !== origin) return null;
  const target = miniAppHref(url.pathname + url.search + url.hash);
  return target === miniAppPath || target.startsWith(miniAppPath + "/") ||
    target.startsWith(miniAppPath + "?") || target.startsWith(miniAppPath + "#") ? target : null;
}
