import { getDb } from "@/lib/server/db";
import { hasEventsAccess, privateEventsReply as reply } from "@/lib/server/internal-access";
import { listPublishedEventSlugs } from "@/lib/server/repo/events";
import { getSettings } from "@/lib/server/repo/settings";
import { eventsIndexing } from "@/lib/shared/site-indexing";

export function GET(request: Request) {
  if (!hasEventsAccess(request)) return reply({ error: "unauthorized" }, 401);
  const { enabled, origin } = eventsIndexing();
  if (!enabled) return reply({ error: "indexing_disabled" }, 503);
  try {
    const db = getDb();
    return reply({ origin: origin.origin, slugs: listPublishedEventSlugs(db, true), indexable: getSettings(db).seo_indexable === 1 });
  } catch {
    console.error("SEO sitemap: could not read published events from SQLite");
    return reply({ error: "temporarily_unavailable" }, 503);
  }
}
