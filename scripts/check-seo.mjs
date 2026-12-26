import assert from "node:assert/strict";

const [mode, base, canonicalBase = base] = process.argv.slice(2);
assert.ok(base && ["closed", "public"].includes(mode),
  "Usage: node scripts/check-seo.mjs closed|public REQUEST_ORIGIN [CANONICAL_ORIGIN]");
const origin = new URL(base).origin;
const canonicalOrigin = new URL(canonicalBase).origin;
const privatePages = ["/admin/site/login", "/meropriyatiya/admin/login", "/miniapp", "/bronirovanie"];
const corePages = ["/", "/prozhivanie", "/meropriyatiya"];

async function get(path) {
  const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(12000) });
  assert.equal(response.status, 200, path);
  return { body: await response.text(), robots: response.headers.get("x-robots-tag") ?? "" };
}

function isNoindex(page) {
  return /\bnoindex\b/i.test(page.robots) ||
    /<meta\s+name="robots"\s+content="[^"]*\bnoindex\b/i.test(page.body);
}

const [robots, sitemap] = await Promise.all([get("/robots.txt"), get("/sitemap.xml")]);
assert.match(sitemap.body, /<urlset\b[\s\S]*<\/urlset>/i, "Sitemap must contain a URL set");
const locations = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(([, url]) => url);

for (const path of privatePages) assert.ok(isNoindex(await get(path)), path + " must be noindex");

if (mode === "closed") {
  assert.match(robots.body, /^Disallow:\s*\/$/mi);
  assert.equal(locations.length, 0, "Closed sitemap must be empty");
  for (const path of corePages) {
    const page = await get(path);
    assert.ok(isNoindex(page), path + " must be noindex");
    assert.doesNotMatch(page.body, /<script[^>]+type="application\/ld\+json"/i, path);
  }
} else {
  assert.doesNotMatch(robots.body, /^Disallow:\s*\/$/mi);
  assert.ok(robots.body.split(/\r?\n/).includes("Sitemap: " + canonicalOrigin + "/sitemap.xml"));
  assert.ok(locations.length, "Public sitemap is empty");
  assert.equal(new Set(locations).size, locations.length, "Duplicate sitemap URLs");

  for (const location of locations) {
    const url = new URL(location);
    assert.equal(url.origin, canonicalOrigin, location);
    assert.ok(!url.search && !url.hash && !url.username && !url.password, location);
    assert.doesNotMatch(url.pathname, /^\/(?:admin|api|miniapp|meropriyatiya\/(?:admin|api|ticket|payment))(?:\/|$)/, location);
    assert.ok(!privatePages.includes(url.pathname), location);

    const page = await get(url.pathname);
    assert.ok(!isNoindex(page), location + " is in the sitemap and has noindex");
    const canonical = page.body.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
    assert.ok(canonical, location + " has no canonical link");
    assert.equal(new URL(canonical).href, url.href, location);
    const structuredData = [...page.body.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
    if (corePages.includes(url.pathname)) assert.ok(structuredData.length, location + " has no JSON-LD");
    for (const [, json] of structuredData) JSON.parse(json);
  }
}

console.log("SEO checks passed for " + mode + " mode (" + locations.length + " sitemap URLs)");
