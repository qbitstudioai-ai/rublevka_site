import type { MediaAsset } from "./media";
import { extraServicesKey, extraServicesTitle } from "./extra-services";
import { sections } from "./sections";
import type { Season } from "../../events-original/lib/shared/season";

export const seasonBannerSections = {
  ...sections,
  partnery: "Партнёры",
  [extraServicesKey]: extraServicesTitle,
};
export type SeasonBannerSection = keyof typeof seasonBannerSections;
export type SeasonMediaTarget = SeasonBannerSection | "map";
export type SeasonMedia = Partial<Record<SeasonMediaTarget, Partial<Record<Season, string>>>>;

export const seasonNames: Record<Season, string> = {
  spring: "Весна", summer: "Лето", autumn: "Осень", winter: "Зима",
};

export const mapSourceSize = 1254;
export const mapSizeError = "Для карты выберите подложку 1254 × 1254 пикселей.";

export function fitsMapSource({ width, height }: Pick<MediaAsset, "width" | "height">) {
  return width === mapSourceSize && height === mapSourceSize;
}

export function seasonalMediaIds(value: SeasonMedia) {
  return new Set(Object.values(value).flatMap((slots) => Object.values(slots)));
}
