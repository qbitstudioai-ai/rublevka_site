const defaultOrigin = "http://localhost:3000";
export const stagingHostname = "rublevka.allqbit.ru";
export const blockedRobotsHeader = "noindex, nofollow, noarchive";

function readUrl(value: string) {
  if (!URL.canParse(value)) throw new Error("The public site URL must be absolute");
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("The public site URL must use HTTP or HTTPS");
  }
  return url;
}

function requirePublicOrigin(value: string | undefined, variable: string) {
  if (!value) throw new Error(variable + " is required when SEO_INDEXING_ENABLED=true");
  const url = readUrl(value);
  const hostname = url.hostname.replace(/\.$/, "");
  if (hostname === stagingHostname) throw new Error("SEO indexing is forbidden for " + stagingHostname);
  if (url.protocol !== "https:" || url.hostname !== hostname ||
      hostname.endsWith(".localhost") || !hostname.includes(".") || /^[\d.]+$/.test(hostname) ||
      url.username || url.password || url.href !== url.origin + "/") {
    throw new Error(variable + " must be a public HTTPS origin");
  }
  return url;
}

export function siteIndexing(env: Record<string, string | undefined> = process.env) {
  const enabled = env.SEO_INDEXING_ENABLED === "true";
  const origin = enabled
    ? requirePublicOrigin(env.SITE_URL?.trim(), "SITE_URL")
    : readUrl(env.SITE_URL?.trim() || defaultOrigin);
  return { enabled, origin };
}

export function eventsIndexing(env: Record<string, string | undefined> = process.env) {
  const site = siteIndexing(env);
  const appUrl = env.APP_URL?.trim();
  if (!site.enabled) return { enabled: false, origin: appUrl ? readUrl(appUrl) : site.origin };
  const origin = requirePublicOrigin(appUrl, "APP_URL");
  if (origin.origin !== site.origin.origin) throw new Error("APP_URL must match SITE_URL for SEO indexing");
  return { enabled: true, origin };
}
