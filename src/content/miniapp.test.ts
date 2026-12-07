import assert from "node:assert/strict";
import test from "node:test";
import * as links from "./miniapp";

test("Mini App section links retain booking state and use the existing event registration", () => {
  assert.equal(links.miniAppHref("/"), "/miniapp");
  assert.equal(links.miniAppHref("/bronirovanie?room=double#guest-content"), "/miniapp/bronirovanie?room=double#guest-content");
  assert.equal(links.miniAppHref("/meropriyatiya"), "/miniapp/meropriyatiya");
  assert.equal(links.miniAppHref("/meropriyatiya/event/june?from=chat#registration"), "/miniapp/meropriyatiya/event/june?from=chat#registration");
  assert.equal(links.miniAppHref("//example.org/karta"), "//example.org/karta");
  assert.equal(links.miniAppHref("/prozhivanie/cottage"), "/miniapp/prozhivanie/cottage");
  assert.equal(links.miniAppHref("/prozhivanie?room=cottage"), "/miniapp/prozhivanie?room=cottage");
  assert.equal(links.miniAppHref("/prozhivanie/invalid"), "/prozhivanie/invalid");
  assert.equal(links.miniAppHref("/prozhivanie/room/extra"), "/prozhivanie/room/extra");
  assert.equal(links.miniAppHref("/banketnye-zaly/large-hall"), "/miniapp/banketnye-zaly/large-hall");
  assert.equal(links.miniAppHref("/banya/steam-room?from=chat"), "/miniapp/banya/steam-room?from=chat");
  assert.equal(links.miniAppHref("/banya/steam-room/extra"), "/banya/steam-room/extra");
});

test("Mini App cards preserve the current origin boundary and handle event and legal links", () => {
  const origin = "https://example.test";
  assert.equal(links.miniAppCardHref(origin + "/meropriyatiya/event/summer", origin), "/miniapp/meropriyatiya/event/summer");
  assert.equal(links.miniAppCardHref("/privacy-policy#rights", origin), "/miniapp/privacy-policy#rights");
  assert.equal(links.miniAppCardHref("/miniapp/karta#hall", origin), "/miniapp/karta#hall");
  assert.equal(links.miniAppCardHref("/admin", origin), null);
  assert.equal(links.miniAppCardHref("https://external.test/karta", origin), null);
  assert.equal(links.miniAppCardHref("javascript:alert(1)", origin), null);
  assert.equal(links.miniAppHref("/meropriyatiya/payment/b3f2d45a-6994-4fa8-af48-7b77af16c9f3"), "/miniapp/meropriyatiya/payment/b3f2d45a-6994-4fa8-af48-7b77af16c9f3");
});
