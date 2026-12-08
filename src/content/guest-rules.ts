import type { SiteData } from "@/server/cms/model";

export const guestRulesHref = "/pravila";
export const guestRulesTitle = "Правила посещения и проживания";

export function hasGuestRules(info: SiteData["contacts"]["guestInformation"]) {
  return Boolean(info?.visitingTerms || info?.stayRules);
}
