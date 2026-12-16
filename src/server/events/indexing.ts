import { z } from "zod";
import { eventCanonicalPath, eventsIndexPath, eventsPath } from "../../../events-original/lib/shared/events-index";
import { SLUG_PATTERN } from "../../../events-original/lib/slug";

const eventIndex = z.strictObject({
  origin: z.string(),
  slugs: z.array(z.string().regex(SLUG_PATTERN)),
  indexable: z.boolean().optional(),
});

export async function eventsSitemapPaths(siteUrl: URL) {
  const key = process.env.ASSISTANT_EVENTS_KEY;
  if (!key) throw new Error("SEO sitemap: internal events credentials are missing");
  const endpoint = new URL(eventsIndexPath, process.env.EVENTS_ORIGINAL_ORIGIN ?? "http://127.0.0.1:3271");
  const response = await fetch(endpoint, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: "Bearer " + key },
  }).catch(() => {
    throw new Error("SEO sitemap: events source is unreachable");
  });
  if (!response.ok) throw new Error("SEO sitemap: events source replied with HTTP " + response.status);
  const result = eventIndex.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new Error("SEO sitemap: invalid events manifest");
  if (result.data.origin !== siteUrl.origin) throw new Error("SEO sitemap: events origin does not match SITE_URL");
  return [...(result.data.indexable === false ? [] : [eventsPath]), ...new Set(result.data.slugs.map(eventCanonicalPath))];
}
