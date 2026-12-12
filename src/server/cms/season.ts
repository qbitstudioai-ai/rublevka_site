import { setTimeout as delay } from "node:timers/promises";
import type { MediaAsset } from "@/content/media";
import type { SeasonMediaTarget } from "@/content/season-media";
import type { QueryConfig, QueryResultRow } from "pg";
import { cache } from "react";
import {
  getSeasonSelection,
  parsePublishedSeason,
  readSeasonSettings,
  selectSeasonSettings,
} from "../../../events-original/lib/shared/season";
import { pool } from "../events/db";

const readTimeoutMs = 1_500;
async function readSeasonRow<T extends QueryResultRow>(query: QueryConfig) {
  const config = { ...query, query_timeout: readTimeoutMs };
  const deadline = new AbortController();
  try {
    const { rows: [row] } = await Promise.race([
      pool.query<T>(config),
      delay(readTimeoutMs, undefined, { signal: deadline.signal }).then(() => {
        throw new Error("Season read timeout");
      }),
    ]);
    return row;
  } finally {
    deadline.abort();
  }
}

export const getCurrentSeason = cache(async () => {
  const fallback = readSeasonSettings(process.env);
  if (fallback.mode === "preview" || process.env.CMS_ENABLED !== "true") {
    return getSeasonSelection(fallback);
  }
  try {
    const row = await readSeasonRow<{ published: unknown }>({
      text: "select published from public.cms_site_documents where key = $1",
      values: ["season"],
    });
    const published = parsePublishedSeason(row?.published);
    if (row && !published) console.warn("Invalid published season setting; using environment/calendar.");
    return getSeasonSelection(selectSeasonSettings(process.env, published));
  } catch {
    console.warn("Published season setting unavailable; using environment/calendar.");
    return getSeasonSelection(fallback);
  }
});

export const getSeasonMedia = cache(async (target: SeasonMediaTarget) => {
  if (process.env.CMS_ENABLED !== "true") return undefined;
  const { season } = await getCurrentSeason();
  try {
    const row = await readSeasonRow<{ asset: MediaAsset }>({
      text: `
        select asset
        from public.cms_site_documents as seasonal
        join public.cms_site_documents as media on media.key = 'media'
        cross join lateral jsonb_array_elements(media.published->'items') as item(asset)
        where seasonal.key = 'season-media'
          and asset->>'id' = seasonal.published #>> array[$1, $2]::text[]
      `,
      values: [target, season],
    });
    return row?.asset;
  } catch {
    console.warn("Published seasonal media unavailable; using the section's default image.");
    return undefined;
  }
});
