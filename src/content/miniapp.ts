import { sectionIds } from "./sections";

export const miniAppPath = "/miniapp";
export const miniAppSections = [...sectionIds, "karta", "bronirovanie",
  "meropriyatiya", "privacy-policy", "soglashenie-ob-obrabotke-personalnyh-dannyh"] as const;

export function miniAppHref(href: string) {
  const [path] = href.split(/[?#]/, 1);
  if (path === "/") return miniAppPath + href.slice(1);
  return miniAppSections.some((section) => path === "/" + section) ? miniAppPath + href : href;
}
