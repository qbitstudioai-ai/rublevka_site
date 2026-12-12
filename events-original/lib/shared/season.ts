export const seasons = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof seasons)[number];

export type PublishedSeasonSettings = { mode: "auto" } | { mode: "manual"; season: Season };
type SeasonSettings = PublishedSeasonSettings | { mode: "preview"; season: Season };
export type SeasonSelection = SeasonSettings & { season: Season };

export const forwardedSeasonHeader = "x-rublevka-site-season";

const siteMonth = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Volgograd",
  month: "numeric",
});
const siteYear = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Volgograd",
  year: "numeric",
});
const starts = [[3, "spring"], [6, "summer"], [9, "autumn"], [12, "winter"]] as const;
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


export function parsePublishedSeason(value: unknown): PublishedSeasonSettings | null {
  if (typeof value !== "object" || value === null || !("mode" in value)) return null;
  const keys = Object.keys(value);
  if (value.mode === "auto" && keys.length === 1 && keys[0] === "mode") return { mode: "auto" };
  if (value.mode === "manual" && keys.length === 2 && keys.includes("mode") && keys.includes("season") &&
      "season" in value && isSeason(value.season)) return { mode: "manual", season: value.season };
  return null;
}

export function selectSeasonSettings(
  env: Readonly<Record<string, string | undefined>>,
  published: unknown,
): SeasonSettings {
  const fallback = readSeasonSettings(env);
  return fallback.mode === "preview" ? fallback : parsePublishedSeason(published) ?? fallback;
}

export function parseForwardedSeason(value: string | null, development: boolean): SeasonSelection | null {
  const [mode, season, extra] = value?.split(":") ?? [];
  if (extra !== undefined || !isSeason(season)) return null;
  if (mode === "auto" || mode === "manual" || (mode === "preview" && development)) return { mode, season };
  return null;
}

export function getNextSeasonChange(date = new Date()) {
  const month = Number(siteMonth.format(date));
  const [nextMonth, season] = starts.find(([start]) => start > month) ?? starts[0];
  const year = Number(siteYear.format(date)) + Number(nextMonth <= month);
  return { date: `${year}-${String(nextMonth).padStart(2, "0")}-01`, season };
}
