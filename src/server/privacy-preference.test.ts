import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/(public)/privacy-choice/route";
import { proxy } from "../proxy";
import { forwardedSeasonHeader } from "../../events-original/lib/shared/season";
import {
  allowsOptionalCookies, privacyPreferenceCookie, privacyReturnHeader,
} from "../../events-original/lib/shared/privacy-preference";
import {
  isMetrikaPath, metrikaAdvertisingSearch, metrikaCommercialGoal, metrikaCounterForHost, metrikaCounterHeader,
  metrikaOrigin, metrikaReferrer, metrikaUtmHeader, readMetrikaUtmValues,
} from "../../events-original/lib/shared/metrika";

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
  const response = GET(new NextRequest(origin + "/privacy-choice"));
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

test("Metrika is enabled only on the official host and excludes private paths and arbitrary query data", () => {
  const env = { SITE_URL: metrikaOrigin, METRIKA_ENABLED: "true", METRIKA_COUNTER_ID: "12345" };
  assert.equal(metrikaCounterForHost("rublevka34.com", env), 12345);
  for (const host of ["rublevka.allqbit.ru", "localhost:3000", "www.rublevka34.com", "rublevka34.com.example"]) {
    assert.equal(metrikaCounterForHost(host, env), undefined);
  }
  assert.equal(metrikaCounterForHost("rublevka34.com", { ...env, METRIKA_ENABLED: "false" }), undefined);
  assert.equal(metrikaCounterForHost("rublevka34.com", { ...env, METRIKA_COUNTER_ID: "0" }), undefined);
  for (const path of ["/", "/meropriyatiya", "/meropriyatiya/event/novogodnyaya-noch"]) {
    assert.equal(isMetrikaPath(path, ""), true);
    assert.equal(isMetrikaPath(path, "?email=private@example.test"), false);
  }
  for (const path of ["/admin/site", "/karta/redaktor", "/miniapp", "/bronirovanie",
    "/meropriyatiya/ticket/guest", "/meropriyatiya/payment/guest", "/blog/guest-1234567890"]) {
    assert.equal(isMetrikaPath(path, ""), false);
  }
});

test("campaign attribution admits only approved UTM codes and opaque Yandex click numbers", () => {
  const approved = readMetrikaUtmValues(JSON.stringify({
    utm_source: ["trade-publication"],
    utm_campaign: ["winter-direct"],
    utm_content: ["banner-a"],
    utm_term: ["family-stay"],
    utm_id: ["winter-01"],
  }));
  const campaign = "?utm_source=yandex&utm_medium=cpc&utm_campaign=winter-direct&utm_content=banner-a" +
    "&utm_term=family-stay&utm_id=winter-01&yclid=1234567890123456789";
  assert.equal(metrikaAdvertisingSearch(campaign, approved), campaign);
  assert.equal(isMetrikaPath("/meropriyatiya", campaign, approved), true);
  assert.equal(isMetrikaPath("/meropriyatiya/payment/fixture", campaign, approved), false);
  assert.equal(metrikaAdvertisingSearch("?utm_source=trade-publication", approved), "?utm_source=trade-publication");
  assert.equal(metrikaAdvertisingSearch("?yclid=12345678901234567890"), "?yclid=12345678901234567890");
  for (const search of [
    "?utm_source=yandex&reservation=private", "?utm_source=yandex&payment_token=private",
    "?utm_source=yandex&email=guest%40example.test", "?utm_campaign=unreviewed-person",
    "?utm_content=77777777777", "?utm_term=guest%40example.test", "?utm_id=order_123",
    "?yclid=79990001122", "?yclid=18446744073709551616", "?yclid=opaque_payment_secret",
    "?utm_source=yandex&utm_source=google",
    "?utm_source=%79andex", "?utm_source=yandex&&utm_medium=cpc", "?utm_source=yandex&gclid=unsupported",
    "?utm_source=yandex&", "?utm_referrer=private", "?utm_source=", "?",
  ]) {
    assert.equal(metrikaAdvertisingSearch(search, approved), undefined, search);
  }
  assert.deepEqual(readMetrikaUtmValues('{"utm_campaign":["guest@example.test"]}'), {});
  assert.deepEqual(readMetrikaUtmValues('{"__proto__":["example"]}'), {});
  assert.deepEqual(readMetrikaUtmValues("{invalid}"), {});
});

test("commercial goals classify a link without returning destination data", () => {
  const cases = [
    ["tel:+79991234567", "phone_click"],
    ["/bronirovanie", "booking_click"],
    ["/bronirovanie/?room=cottage&arrival=2098-01-15&guests=3#stay", "booking_click"],
    ["tel:", undefined],
    ["mailto:guest@example.test", undefined],
    ["https://example.test/bronirovanie", undefined],
    ["https://rublevka.allqbit.ru/bronirovanie", undefined],
    ["https://guest@rublevka34.com/bronirovanie", undefined],
    ["/miniapp/bronirovanie", undefined],
    ["/bronirovanie/payment", undefined],
  ] as const;
  for (const [href, goal] of cases) assert.equal(metrikaCommercialGoal(new URL(href, metrikaOrigin)), goal);
  assert.equal(isMetrikaPath("/bronirovanie", ""), false);
});

test("unpaid sources use public source and medium codes without environment overrides", () => {
  for (const [source, medium] of [["yandex_maps", "referral"], ["2gis", "referral"], ["vk", "social"], ["telegram", "social"]]) {
    const search = `?utm_source=${source}&utm_medium=${medium}`;
    assert.equal(metrikaAdvertisingSearch(search), search);
    assert.equal(isMetrikaPath("/", search), true);
    assert.equal(isMetrikaPath("/meropriyatiya", search), true);
    assert.equal(metrikaAdvertisingSearch(search + "&email=guest%40example.test"), undefined);
  }
});

test("the initial Direct configuration accepts resolved placement and device values", () => {
  const approved = readMetrikaUtmValues('{"utm_source":["ya"],"utm_campaign":["rublevka-direct"],"utm_content":["search","context"],"utm_term":["desktop","mobile","tablet"]}');
  const prefix = "?utm_source=ya&utm_medium=cpc&utm_campaign=rublevka-direct";
  for (const [placement, device] of [["search", "desktop"], ["context", "mobile"], ["context", "tablet"]]) {
    const search = prefix + `&utm_content=${placement}&utm_term=${device}&yclid=1234567890123456789`;
    assert.equal(metrikaAdvertisingSearch(search, approved), search);
  }
  assert.equal(metrikaAdvertisingSearch(prefix + "&utm_content={source_type}", approved), undefined);
  assert.equal(metrikaAdvertisingSearch(prefix + "&utm_term=unapproved-keyword", approved), undefined);
});

test("analytics distinguishes direct visits and external origins while rejecting private referrers", () => {
  assert.equal(metrikaReferrer(""), "");
  assert.equal(metrikaReferrer("https://www.google.com/"), "https://www.google.com/");
  assert.equal(metrikaReferrer("https://yandex.ru/"), "https://yandex.ru/");
  assert.equal(metrikaReferrer("https://publisher.example/"), "https://publisher.example/");
  assert.equal(metrikaReferrer(metrikaOrigin + "/galereya?utm_source=vk"), metrikaOrigin + "/galereya");
  for (const referrer of [
    "https://www.google.com/search?q=guest", "https://example.test/?token=private",
    "https://example.test/#private", "https://guest:private@example.test/", "http://127.0.0.1/",
    metrikaOrigin + "/bronirovanie", metrikaOrigin + "/galereya?phone=private",
  ]) assert.equal(metrikaReferrer(referrer), undefined, referrer);
});

test("analytics consent is explicit, saved to the existing cookie and revocable", async () => {
  const config = {
    SITE_URL: metrikaOrigin, METRIKA_ENABLED: "true", METRIKA_COUNTER_ID: "12345",
    METRIKA_UTM_VALUES: '{"utm_campaign":["winter-direct"]}',
  };
  const original = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  Object.assign(process.env, config);
  try {
    const route = metrikaOrigin + "/privacy-choice";
    const read = (cookie: string) => GET(new NextRequest(route, { headers: {
      Accept: "application/json", Cookie: privacyPreferenceCookie + "=" + cookie,
    } })).json();
    assert.equal((await read("accepted")).analyticsAccepted, false);
    const settings = await GET(new NextRequest(route)).text();
    assert.match(settings, /Нажимая «Разрешить аналитику»/);
    assert.match(settings, /aria-describedby="privacy-analytics-consent"/);
    const accepted = await POST(new NextRequest(route, {
      method: "POST", headers: { Accept: "application/json" },
      body: new URLSearchParams({ preference: "accepted-analytics" }),
    }));
    assert.equal(accepted.status, 204);
    assert.equal(accepted.cookies.get(privacyPreferenceCookie)?.value, "accepted-analytics");
    assert.equal(accepted.cookies.get(privacyPreferenceCookie)?.httpOnly, true);
    assert.equal((await read("accepted-analytics")).analyticsAccepted, true);
    assert.equal(allowsOptionalCookies("accepted-analytics"), true);
    const invalidOrigin = await POST(new NextRequest(route, {
      method: "POST",
      headers: { Origin: "https://subdomain.rublevka34.com", "Sec-Fetch-Site": "same-site" },
      body: new URLSearchParams({ preference: "accepted-analytics" }),
    }));
    assert.equal(invalidOrigin.status, 403);

    const declined = await POST(new NextRequest(route, {
      method: "POST",
      headers: { Accept: "application/json", Cookie: "_ym_uid=synthetic; unrelated=preserve" },
      body: new URLSearchParams({ preference: "declined" }),
    }));
    assert.equal(declined.status, 204);
    assert.equal(declined.cookies.get(privacyPreferenceCookie)?.value, "declined");
    const cookies = declined.headers.getSetCookie().filter((cookie) => cookie.startsWith("_ym_uid=;"));
    assert.equal(cookies.length, 2);
    assert.ok(cookies.some((cookie) => cookie.includes("Domain=rublevka34.com")));
    assert.equal((await read("declined")).analyticsAccepted, false);

    const staging = "https://rublevka.allqbit.ru";
    assert.equal((await POST(new NextRequest(staging + "/privacy-choice", {
      method: "POST", body: new URLSearchParams({ preference: "accepted-analytics" }),
    }))).status, 400);
    const forwarded = "x-middleware-request-" + metrikaCounterHeader;
    for (const [site, expected] of [[metrikaOrigin, "12345"], [staging, null]] as const) {
      const request = new NextRequest(site + "/meropriyatiya", {
        headers: { [metrikaCounterHeader]: "999", [metrikaUtmHeader]: '{"utm_campaign":["forged"]}' },
      });
      const response = await proxy(request);
      assert.equal(response.headers.get(forwarded), expected);
      assert.equal(response.headers.get("x-middleware-request-" + metrikaUtmHeader),
        expected ? config.METRIKA_UTM_VALUES : null);
    }
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
