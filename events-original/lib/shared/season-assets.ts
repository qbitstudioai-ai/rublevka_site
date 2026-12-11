import { cache, type CSSProperties } from "react";
import { getSeasonSelection, readSeasonSettings, type Season } from "./season";

type SharedArtworkSlot = "section-background" | "section-banner" | "section-decoration";
type SiteArtworkSlot = SharedArtworkSlot | "book-background" | "book-cover" | "book-spread"
  | "book-folio" | "book-carving" | "book-decoration" | "map-layer";

type ArtworkSurface = "site" | "events";

type SeasonArtwork = {
  blogBanner?: { alt: string; width: number; height: number };
  site?: readonly SiteArtworkSlot[];
  events?: readonly SharedArtworkSlot[];
};

const blogBannerSize = { width: 1599, height: 900 };
const artwork: Record<Season, SeasonArtwork> = {
  spring: { blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» среди весенних цветов и дубов" } },
  summer: { blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» в летнем саду среди дубов" } },
  autumn: { blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» среди золотых осенних листьев" } },
  winter: {
    site: ["book-cover"],
    blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» среди заснеженных дубов" },
  },
};

export const getCurrentSeason = cache(() => getSeasonSelection(readSeasonSettings(process.env)));

export function getSeasonBlogBanner(season: Season) {
  const banner = artwork[season].blogBanner;
  if (!banner) return undefined;
  const src = `/art/seasons/${season}/blog-banner.webp`;
  return {
    id: `blog-banner-${season}`,
    src,
    sourceUrl: src,
    description: "Сезонная иллюстрация блога.",
    focalPoint: "50% 50%" as const,
    ...banner,
  };
}

type ArtworkStyle = CSSProperties & Partial<Record<`--season-${SiteArtworkSlot}`, string>>;

export function seasonArtworkVariables(
  season: Season,
  surface: ArtworkSurface,
  entry = artwork[season],
): ArtworkStyle {
  const prefix = surface === "events" ? "/meropriyatiya" : "";
  const slots = entry[surface] ?? [];
  return Object.fromEntries(slots.map((slot) => [
    `--season-${slot}`,
    `url("${prefix}/art/seasons/${season}/${slot}.webp")`,
  ]));
}

export function getSeasonAttributes(surface: ArtworkSurface) {
  const { mode, season } = getCurrentSeason();
  return {
    className: "season-scope",
    "data-season": season,
    "data-season-mode": mode,
    style: seasonArtworkVariables(season, surface),
  };
}
