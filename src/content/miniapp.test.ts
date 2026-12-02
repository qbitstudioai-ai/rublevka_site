import assert from "node:assert/strict";
import test from "node:test";
import * as links from "./miniapp";

test("Mini App section links retain booking state and use the existing event registration", () => {
  assert.equal(links.miniAppHref("/"), "/miniapp");
  assert.equal(links.miniAppHref("/bronirovanie?room=double#guest-content"), "/miniapp/bronirovanie?room=double#guest-content");
  assert.equal(links.miniAppHref("/meropriyatiya"), "/miniapp/meropriyatiya");
  assert.equal(links.miniAppHref("/meropriyatiya/event/june"), "/meropriyatiya/event/june");
  assert.equal(links.miniAppHref("//example.org/karta"), "//example.org/karta");
});
