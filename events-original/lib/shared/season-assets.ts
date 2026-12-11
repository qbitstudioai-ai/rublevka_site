import type { CSSProperties } from "react";
import { getSeasonSelection, readSeasonSettings, type Season } from "./season";

type SharedArtworkSlot = "section-background" | "section-banner" | "section-decoration";
type SiteArtworkSlot = SharedArtworkSlot | "book-background" | "book-cover" | "book-spread"
  | "book-folio" | "book-carving" | "book-decoration" | "map-layer";

type SeasonArtwork = {
  site?: readonly SiteArtworkSlot[];
  events?: readonly SharedArtworkSlot[];
};

const artwork: Record<Season, SeasonArtwork> = {
  spring: {},
  summer: {},
  autumn: {},
  winter: { site: ["book-cover"] },
};

type ArtworkStyle = CSSProperties & Partial<Record<`--season-${SiteArtworkSlot}`, string>>;

export function seasonArtworkVariables(
  season: Season,
  surface: keyof SeasonArtwork,
  entry = artwork[season],
): ArtworkStyle {
  const prefix = surface === "events" ? "/meropriyatiya" : "";
  const slots = entry[surface] ?? [];
  return Object.fromEntries(slots.map((slot) => [
    `--season-${slot}`,
    `url("${prefix}/art/seasons/${season}/${slot}.webp")`,
  ]));
}

export function getSeasonAttributes(surface: keyof SeasonArtwork) {
  const { mode, season } = getSeasonSelection(readSeasonSettings(process.env));
  return {
    className: "season-scope",
    "data-season": season,
    "data-season-mode": mode,
    style: seasonArtworkVariables(season, surface),
  };
}
