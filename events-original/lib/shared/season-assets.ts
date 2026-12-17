import { existsSync } from "node:fs";
import type { CSSProperties } from "react";
import type { Season, SeasonSelection } from "./season";

type SharedArtworkSlot = "section-background" | "section-banner" | "section-decoration";
type SiteArtworkSlot = SharedArtworkSlot | "book-background" | "book-cover" | "book-spread"
  | "book-folio" | "book-carving" | "book-decoration" | "map-layer";

type ArtworkSurface = "site" | "events";

function artworkPath(season: Season, surface: ArtworkSurface, slot: SiteArtworkSlot) {
  const prefix = surface === "events" ? "/meropriyatiya" : "";
  return `${prefix}/art/seasons/${season}/${slot}.webp`;
}

export function getSeasonSectionBackground(season: Season) {
  return artworkPath(season, "site", "section-background");
}

type SeasonArtwork = {
  blogBanner?: { alt: string; width: number; height: number };
  site?: readonly SiteArtworkSlot[];
  events?: readonly SharedArtworkSlot[];
};

const blogBannerSize = { width: 1599, height: 900 };
const decoratedSection = ["section-background", "section-decoration"] as const;
const coveredBook = ["book-cover", ...decoratedSection] as const;
const previewBookSlots = ["book-spread", "book-folio"] as const;

const artwork: Record<Season, SeasonArtwork> = {
  spring: {
    site: coveredBook,
    events: decoratedSection,
    blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» среди весенних цветов и дубов" },
  },
  summer: {
    site: coveredBook,
    events: decoratedSection,
    blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» в летнем саду среди дубов" },
  },
  autumn: {
    site: ["section-background"],
    events: ["section-background"],
    blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» среди золотых осенних листьев" },
  },
  winter: {
    site: coveredBook,
    events: decoratedSection,
    blogBanner: { ...blogBannerSize, alt: "Книга «Рублевка» среди заснеженных дубов" },
  },
};

export function getSeasonCover(season: Season) {
  return artwork[season].site?.includes("book-cover")
    ? `/art/seasons/${season}/book-cover.webp`
    : "/art/book/cover-oak.webp";
}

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
  const slots = entry[surface] ?? [];
  return Object.fromEntries(slots.map((slot) => [
    `--season-${slot}`,
    `url("${artworkPath(season, surface, slot)}")`,
  ]));
}

export function getSeasonAttributes(surface: ArtworkSurface, { mode, season }: SeasonSelection) {
  const entry = artwork[season];
  const previewSlots = mode === "preview" && surface === "site" && season !== "autumn"
    ? previewBookSlots.filter((slot) => existsSync(`public/art/seasons/${season}/${slot}.webp`))
    : [];
  const style = seasonArtworkVariables(season, surface, {
    ...entry,
    site: [...(entry.site ?? []), ...previewSlots],
  });
  return {
    className: "season-scope",
    "data-season": season,
    "data-season-mode": mode,
    style,
  };
}
