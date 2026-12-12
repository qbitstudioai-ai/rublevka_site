import { setTimeout as delay } from "node:timers/promises";
import { cache } from "react";
import {
  getSeasonSelection,
  parsePublishedSeason,
  readSeasonSettings,
  selectSeasonSettings,
} from "../../../events-original/lib/shared/season";
import { pool } from "../events/db";

const readTimeoutMs = 1_500;
const publishedSeasonQuery = {
  text: "select published from public.cms_site_documents where key = $1",
  values: ["season"],
  query_timeout: readTimeoutMs,
};

export const getCurrentSeason = cache(async () => {
  const fallback = readSeasonSettings(process.env);
  if (fallback.mode === "preview" || process.env.CMS_ENABLED !== "true") {
    return getSeasonSelection(fallback);
  }
  const deadline = new AbortController();
  try {
    const { rows: [row] } = await Promise.race([
      pool.query<{ published: unknown }>(publishedSeasonQuery),
      delay(readTimeoutMs, undefined, { signal: deadline.signal }).then(() => {
        throw new Error("Season read timeout");
      }),
    ]);
    const published = parsePublishedSeason(row?.published);
    if (row && !published) console.warn("Invalid published season setting; using environment/calendar.");
    return getSeasonSelection(selectSeasonSettings(process.env, published));
  } catch {
    console.warn("Published season setting unavailable; using environment/calendar.");
    return getSeasonSelection(fallback);
  } finally {
    deadline.abort();
  }
});
