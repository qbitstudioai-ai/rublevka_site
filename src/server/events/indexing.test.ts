import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { eventsIndexing, siteIndexing } from "../../../events-original/lib/shared/site-indexing";
import { eventsSitemapPaths } from "./indexing";

const origin = new URL("https://rublevka-launch.example");

test("indexing requires an explicit matching HTTPS origin and rejects staging", () => {
  const enabled = { SEO_INDEXING_ENABLED: "true" };
  assert.equal(siteIndexing({}).enabled, false);
  assert.throws(() => siteIndexing(enabled), /SITE_URL is required/);
  for (const SITE_URL of ["http://rublevka-launch.example", "https://127.0.0.1", origin.href + "nested", origin.href + "?"]) {
    assert.throws(() => siteIndexing({ ...enabled, SITE_URL }), /public HTTPS origin/);
  }
  for (const SITE_URL of ["https://rublevka.allqbit.ru", "https://RUBLEVKA.allqbit.ru.:443"]) {
    assert.throws(() => siteIndexing({ ...enabled, SITE_URL }), /indexing is forbidden/);
  }
  assert.throws(() => eventsIndexing({ ...enabled, SITE_URL: origin.href }), /APP_URL is required/);
  assert.throws(() => eventsIndexing({ ...enabled, SITE_URL: origin.href, APP_URL: "https://other.example" }), /must match SITE_URL/);
  assert.throws(() => eventsIndexing({ ...enabled, SITE_URL: origin.href, APP_URL: "https://rublevka.allqbit.ru" }), /indexing is forbidden/);
  assert.deepEqual(eventsIndexing({ ...enabled, SITE_URL: origin.href, APP_URL: origin.origin }), { enabled: true, origin });
});

test("sitemap adapter rejects unavailable, invalid, redirected and mismatched sources", async (t) => {
  let status = 200;
  let body: unknown = { origin: origin.origin, slugs: ["future", "completed", "future"] };
  const requests: { path?: string; authorization?: string }[] = [];
  const server = createServer((request, response) => {
    requests.push({ path: request.url, authorization: request.headers.authorization });
    response.writeHead(status, { "Content-Type": "application/json", Location: "/redirected" });
    response.end(JSON.stringify(body));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  t.after(() => { if (server.listening) server.close(); });
  const env = { ...process.env, ASSISTANT_EVENTS_KEY: "local-test", EVENTS_ORIGINAL_ORIGIN: "http://127.0.0.1:" + address.port };
  const originalEnv = process.env;
  process.env = env;
  t.after(() => { process.env = originalEnv; });

  assert.deepEqual(await eventsSitemapPaths(origin), [
    "/meropriyatiya", "/meropriyatiya/event/future", "/meropriyatiya/event/completed",
  ]);
  assert.deepEqual(requests[0], { path: "/meropriyatiya/api/internal/seo", authorization: "Bearer local-test" });
  status = 503;
  await assert.rejects(eventsSitemapPaths(origin), /HTTP 503/);
  status = 307;
  await assert.rejects(eventsSitemapPaths(origin), /source is unreachable/);
  assert.equal(requests.some(({ path }) => path === "/redirected"), false);
  status = 200;
  body = { origin: "https://other.example", slugs: [] };
  await assert.rejects(eventsSitemapPaths(origin), /origin does not match/);
  body = { origin: origin.origin, slugs: ["../payment/private"] };
  await assert.rejects(eventsSitemapPaths(origin), /invalid events manifest/);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await assert.rejects(eventsSitemapPaths(origin), /source is unreachable/);
});
