import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/(public)/privacy-choice/route";
import { proxy } from "../proxy";
import { forwardedSeasonHeader } from "../../events-original/lib/shared/season";
import { privacyPreferenceCookie, privacyReturnHeader } from "../../events-original/lib/shared/privacy-preference";

const origin = "https://rublevka.example";

test("public GET and HEAD preserve the route for browsers and crawlers without a choice", async () => {
  const path = "/prozhivanie/cottage?utm_source=guide";
  for (const method of ["GET", "HEAD"]) {
    for (const agent of ["Mozilla/5.0", "Googlebot", "YandexBot"]) {
      const response = await proxy(new NextRequest(origin + path, { method, headers: { "User-Agent": agent } }));
      assert.equal(response.headers.get("x-middleware-next"), "1");
      assert.equal(response.headers.get("x-middleware-request-" + privacyReturnHeader), path);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      assert.equal(response.headers.get("location"), null);
    }
  }
});

test("mounted events get the same server-selected season with either choice and without a choice", async () => {
  const path = "/meropriyatiya/event/novogodnyaya-noch";
  const forwarded = "x-middleware-request-" + forwardedSeasonHeader;
  const guest = await proxy(new NextRequest(origin + path, { headers: { [forwardedSeasonHeader]: "manual:invalid" } }));
  assert.match(guest.headers.get(forwarded) ?? "", /:(spring|summer|autumn|winter)$/);
  for (const value of ["accepted", "declined"]) {
    const response = await proxy(new NextRequest(origin + path, { headers: { Cookie: privacyPreferenceCookie + "=" + value } }));
    assert.equal(response.headers.get(forwarded), guest.headers.get(forwarded));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});

test("public mutations and private event routes keep their restrictions", async () => {
  const event = origin + "/meropriyatiya/event/novogodnyaya-noch";
  const mutation = new NextRequest(event, { method: "POST" });
  assert.equal((await proxy(mutation)).status, 403);
  const payment = await proxy(new NextRequest(origin + "/meropriyatiya/payment/example"));
  assert.equal(payment.status, 307);
  assert.equal(new URL(payment.headers.get("location")!).pathname, "/privacy-choice");
  for (const suffix of ["", "/miniapp", "/seo"]) {
    const internal = await proxy(new NextRequest(origin + "/meropriyatiya/api/internal" + suffix));
    assert.equal(internal.status, 404);
  }
  const miniApp = await proxy(new NextRequest(origin + "/miniapp"));
  assert.equal(miniApp.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(miniApp.headers.get("cache-control"), "private, no-store");
});

test("preferences remain editable, private and noindex", async () => {
  const response = GET();
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(await response.text(), /name="robots" content="noindex"/);

  const path = "/blog?query=value#section";
  for (const preference of ["accepted", "declined"]) {
    const result = await POST(new NextRequest(origin + "/privacy-choice?next=" + encodeURIComponent(path), {
      method: "POST",
      body: new URLSearchParams({ preference }),
    }));
    assert.equal(result.status, 303);
    assert.equal(result.headers.get("location"), path);
    assert.equal(result.cookies.get(privacyPreferenceCookie)?.value, preference);
    assert.equal(result.cookies.get(privacyPreferenceCookie)?.httpOnly, true);
    assert.equal(result.cookies.get(privacyPreferenceCookie)?.secure, true);
  }
});

test("preference writes validate the choice and return destination", async () => {
  function submit(next: string, preference = "accepted", headers?: HeadersInit) {
    return POST(new NextRequest(origin + "/privacy-choice?next=" + encodeURIComponent(next), {
      method: "POST",
      headers,
      body: new URLSearchParams({ preference }),
    }));
  }
  for (const next of ["https://elsewhere.example", "//elsewhere.example", "/privacy-choice?next=/blog"]) {
    assert.equal((await submit(next)).headers.get("location"), "/");
  }
  assert.equal((await submit("/", "invalid")).headers.get("set-cookie"), null);
  assert.equal((await submit("/", "accepted", { "Sec-Fetch-Site": "cross-site" })).status, 403);
});
