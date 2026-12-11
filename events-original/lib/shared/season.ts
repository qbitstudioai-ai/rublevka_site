export const seasons = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof seasons)[number];

type SeasonOverride = { mode: "manual" | "preview"; season: Season };
type SeasonSettings = { mode: "auto" } | SeasonOverride;
export type SeasonSelection = { mode: "auto"; season: Season } | SeasonOverride;

const siteMonth = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Volgograd",
  month: "numeric",
});
const seasonsByMonth: readonly Season[] = [
  "winter", "winter", "spring", "spring", "spring", "summer",
  "summer", "summer", "autumn", "autumn", "autumn", "winter",
];

function isSeason(value: unknown): value is Season {
  return seasons.some((season) => season === value);
}

export function readSeasonSettings(env: Readonly<Record<string, string | undefined>>): SeasonSettings {
  if (env.NODE_ENV === "development" && isSeason(env.SITE_SEASON_PREVIEW)) {
    return { mode: "preview", season: env.SITE_SEASON_PREVIEW };
  }
  if (env.SITE_SEASON_MODE === "manual" && isSeason(env.SITE_SEASON)) {
    return { mode: "manual", season: env.SITE_SEASON };
  }
  return { mode: "auto" };
}

export function getSeasonSelection(settings: SeasonSettings, date = new Date()): SeasonSelection {
  if (settings.mode !== "auto") return settings;
  return { mode: "auto", season: seasonsByMonth[Number(siteMonth.format(date)) - 1] };
}
