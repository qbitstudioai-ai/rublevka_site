#!/usr/bin/env bash
set -euo pipefail

config=/opt/rublevka-staging-config
export RUBLEVKA_RELEASE=${RUBLEVKA_RELEASE:-$(cat /opt/rublevka-staging/current-commit)}
docker compose -f "$config/compose.yml" exec -T \
  -e STAGING_EXPECT_CHAT_ENABLED="${STAGING_EXPECT_CHAT_ENABLED:-$(sed -n 's/^ASSISTANT_CHAT_ENABLED=//p' "$config/site.env")}" \
  -e STAGING_EXPECT_CHAT_AVAILABLE="${STAGING_EXPECT_CHAT_AVAILABLE:-}" \
  site node --input-type=module - <<'JS'
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";

const origin = "http://127.0.0.1:3000";
const key = { Authorization: "Bearer " + process.env.ASSISTANT_KNOWLEDGE_KEY };
const browser = {
  Cookie: "rublevka_cookie_preference_v2=declined",
};
// An explicit rollback can still use an image built before these checks were added.
const currentChecks = existsSync("scripts/check-seo.mjs");
if (currentChecks) {
  execFileSync(process.execPath, ["scripts/check-seo.mjs", "closed", origin], { stdio: "inherit" });
}
for (const path of ["/", "/prozhivanie", "/banya", "/besedki", "/banketnye-zaly", "/uslugi",
  ...(currentChecks ? ["/dop-uslugi", "/blog", "/partnery", "/pravila"] : []),
  "/galereya", "/karta", "/kontakty", "/bronirovanie", "/admin/site/login", "/meropriyatiya",
  "/meropriyatiya/admin/login", "/meropriyatiya/art/assistant.webp", "/meropriyatiya/api/health"]) {
  const response = await fetch(origin + path, { headers: browser, redirect: "manual", signal: AbortSignal.timeout(12000) });
  assert.equal(response.status, 200, path);
  if (path === "/" || path === "/meropriyatiya") assert.match(await response.text(), /name="robots" content="noindex/i, path);
  else if (currentChecks && path === "/prozhivanie") {
    const listing = await response.text();
    const detailPath = listing.match(/href="(\/prozhivanie\/[a-z\d-]+)"/i)?.[1];
    if (detailPath) {
      const detail = await fetch(origin + detailPath, { headers: browser, redirect: "manual", signal: AbortSignal.timeout(12000) });
      assert.equal(detail.status, 200, detailPath);
      await detail.body?.cancel();
    }
  } else await response.body?.cancel();
}
if (currentChecks) {
  for (const path of ["/smoke-missing/page", "/dop-uslugi/smoke-missing-category"]) {
    const missing = await fetch(origin + path, { headers: browser, redirect: "manual", signal: AbortSignal.timeout(12000) });
    assert.equal(missing.status, 404, path);
    assert.match(await missing.text(), /Страница не найдена/, path);
  }
}
const knowledge = await fetch(origin + "/api/assistant/v1/complex", { headers: key });
assert.equal(knowledge.status, 200);
assert.equal((await knowledge.json()).source, "cms/published");
const events = await fetch(origin + "/api/assistant/v1/events", { headers: key });
assert.equal(events.status, 200);
const catalog = await events.json();
assert.equal(catalog.source, "events-original/sqlite");
if (catalog.data.items.length) {
  const next = new URL(catalog.data.items[0].url);
  assert.equal(next.origin, process.env.SITE_URL);
  const detail = await fetch(origin + next.pathname, { headers: browser, redirect: "manual" });
  assert.equal(detail.status, 200);
  if (detail.body) await detail.body.cancel();
}
const denied = await fetch(origin + "/api/assistant/v1/complex");
assert.equal(denied.status, 401);
const internal = await fetch(origin + "/meropriyatiya/api/internal/assistant/events");
assert.equal(internal.status, 404);
const expectedChat = process.env.STAGING_EXPECT_CHAT_ENABLED;
assert.ok(["true", "false"].includes(expectedChat));
assert.equal(process.env.ASSISTANT_CHAT_ENABLED, expectedChat);
const session = await fetch(origin + "/api/assistant/v1/chat/session", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Assistant-Client": "browser" },
  body: "{}",
  signal: AbortSignal.timeout(12000),
});
assert.equal(session.status, 200);
const { available } = await session.json();
assert.equal(typeof available, "boolean");
const expectedAvailable = process.env.STAGING_EXPECT_CHAT_AVAILABLE;
if (expectedAvailable) {
  assert.ok(["true", "false"].includes(expectedAvailable));
  assert.equal(available, expectedAvailable === "true");
} else if (expectedChat === "false") assert.equal(available, false);
const settingsPath = origin + "/api/assistant/v1/telegram/settings";
const clientKey = process.env.ASSISTANT_TELEGRAM_CLIENT_KEY;
const headers = { "Content-Type": "application/json" };
const unsigned = await fetch(settingsPath, { method: "POST", headers, body: "{}" });
assert.equal(unsigned.status, 401);
if (clientKey && process.env.ASSISTANT_TELEGRAM_DELIVERY_KEY) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  headers["X-Assistant-Timestamp"] = timestamp;
  headers["X-Assistant-Signature"] = createHmac("sha256", clientKey).update(timestamp + ".{}").digest("hex");
  const telegram = await fetch(settingsPath, { method: "POST", headers, body: "{}" });
  assert.equal(telegram.status, 200);
  if (process.env.ASSISTANT_TELEGRAM_ENABLED !== "true") assert.equal((await telegram.json()).available, false);
}
console.log("Staging routes, CMS, event adapter, access boundaries and noindex verified");
JS
