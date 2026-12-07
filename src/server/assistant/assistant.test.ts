import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingRequest, bookingProvider } from "./booking";
import { authorized, redact } from "./security";
import { accommodations, knowledge } from "./knowledge";
import { callback, guestMessage, pageContext, resolveCards } from "./chat-contract";
import { siteDefaults } from "../cms/defaults";
import { plainTelegramText, withTelegramCard } from "./telegram-cards";
import { mergeMemory, publicNeed } from "./memory";

test("booking validates dates and never invents inventory", async () => {
  const input = { arrival: "2099-02-27", departure: "2099-03-02", adults: 2, children: 0 };
  assert.equal(bookingRequest.safeParse({ ...input, arrival: "2099-02-30" }).success, false);
  assert.equal(bookingRequest.safeParse({ ...input, children: 1, childAges: [] }).success, false);
  assert.deepEqual(await bookingProvider.availability(bookingRequest.parse(input)), { status: "provider_not_configured" });
});

test("internal credentials fail closed and common contact identifiers are redacted", () => {
  const request = new Request("http://localhost", { headers: { authorization: "Bearer example" } });
  assert.equal(authorized(request, undefined), false);
  assert.equal(authorized(request, "different"), false);
  assert.equal(redact("Позвоните +7 (927) 555-55-55 или a@example.com @example"), "Позвоните [скрыто] или [скрыто] [скрыто]");
});

test("accommodations omit hidden records and preserve booking IDs", () => {
  const site = structuredClone(siteDefaults);
  site.prozhivanie.items[0].visible = false;
  const incompleteModular = site.prozhivanie.items.find(({ id }) => id === "modular")!;
  incompleteModular.visible = true;
  const items = accommodations(site);
  assert.deepEqual(items.map(({ id }) => id), ["cottage", "bedrooms", "family"]);
  assert.equal(items[0].providerCategoryId, null);
  assert.equal(items[0].mapObjectId, null);
});

test("knowledge keeps legacy capacity and finds six-guest stays by maximum capacity", async () => {
  const { data } = await knowledge("accommodations", undefined, new URLSearchParams("capacity=6"));
  assert.ok("items" in data && Array.isArray(data.items));
  assert.deepEqual(data.items.map((item) => "capacity" in item && [
    item.id, item.capacity, item.standardCapacity, item.maximumCapacity, item.extraBeds, item.extraBedPriceRub,
  ]), [["bedrooms", 4, 4, 6, 2, 1500], ["family", 6, 6, 8, 2, 1500]]);
  assert.deepEqual(data.items.map((item) => "url" in item && new URL(item.url).pathname),
    ["/prozhivanie/bedrooms", "/prozhivanie/family"]);
  const cottage = (await knowledge("accommodations", "cottage", new URLSearchParams())).data;
  assert.ok("url" in cottage && "enquiryUrl" in cottage);
  assert.equal(new URL(cottage.url).pathname, "/prozhivanie/cottage");
  assert.equal(new URL(cottage.enquiryUrl).searchParams.get("room"), "cottage");
  await assert.rejects(knowledge("accommodations", "modular", new URLSearchParams()), { code: "not_found" });
  await assert.rejects(resolveCards([{ type: "accommodation", id: "modular" }]), { code: "invalid_card" });
});

test("capacity always mirrors standardCapacity even with an older number in CMS", () => {
  const site = structuredClone(siteDefaults);
  const room = site.prozhivanie.items[0];
  room.lodging = { ...room.lodging, capacity: 2, standardCapacity: 3 };
  assert.equal(accommodations(site)[0].capacity, 3);
  room.lodging = { ...room.lodging, standardCapacity: undefined };
  assert.equal(accommodations(site)[0].capacity, null);
});

test("a published accommodation with only a detailed description keeps that text for the assistant", () => {
  const site = structuredClone(siteDefaults);
  const item = site.prozhivanie.items.find(({ id }) => id === "modular")!;
  Object.assign(item, { visible: true, photo: "cottage", publicDescription: "Подробный текст." });
  assert.equal(accommodations(site).find(({ id }) => id === item.id)?.description, item.publicDescription);
});

test("booking context validates partial dates and published categories", async () => {
  process.env.CMS_ENABLED = "false";
  const base = { id: "68012265-400f-4edb-be2a-896de907f84d", text: "Подскажите" };
  const { context } = guestMessage.parse({ ...base, context: { path: "/bronirovanie", stay: { adults: 2, categoryId: "family" } } });
  assert.deepEqual(await pageContext(context), {
    route: "/bronirovanie", type: "booking", id: "family", stay: { adults: 2, categoryId: "family" },
  });
  assert.equal(guestMessage.safeParse({ ...base, context: { path: "/bronirovanie", stay: { arrival: "2099-02-30" } } }).success, false);
  assert.deepEqual(await pageContext({ path: "/admin/site" }), { route: "/", type: "other", id: null, stay: null });
  assert.deepEqual(await pageContext({ path: "/prozhivanie/cottage" }), {
    route: "/prozhivanie/cottage", type: "accommodations", id: "cottage", stay: null,
  });
  assert.deepEqual(await pageContext({ path: "/prozhivanie/modular" }), { route: "/", type: "other", id: null, stay: null });
});

test("the assistant callback retains a modular booking preference in memory", () => {
  const parsed = callback.parse({
    dialogId: crypto.randomUUID(), id: crypto.randomUUID(), requestId: crypto.randomUUID(),
    version: 1, source: "assistant", status: "completed", text: "Уточню даты.",
    memory: { need: { categoryId: "modular" } },
  });
  const { need } = mergeMemory({ need: { adults: 2 } }, parsed.memory);
  assert.ok(need);
  assert.deepEqual(publicNeed(JSON.parse(JSON.stringify(need))), { adults: 2, categoryId: "modular" });
});

test("resolves all six Telegram categories through the catalog and event API", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.pathname, "/meropriyatiya/api/internal/assistant/events");
    const paid = url.searchParams.get("id") === "demo";
    return Response.json({ item: {
      id: 8, slug: "demo", active: paid || url.searchParams.get("id") === "partial", title: "Тестовое событие",
      description: "Локальная запись афиши", startsOn: "2099-01-15", startsAt: paid ? "17:30" : null,
      endsOn: "2099-01-15", endsAt: null, priceKopecks: paid ? 125050 : 0, currency: "RUB",
      url: "/meropriyatiya/event/demo", registrationUrl: null, activities: [],
      photo: paid ? "/meropriyatiya/media/photo.jpg" : null,
    } });
  });
  const key = process.env.ASSISTANT_EVENTS_KEY;
  process.env.ASSISTANT_EVENTS_KEY = "local-fixture";
  try {
    const [home, gazebo, hall, bath, service, event, partial] = await resolveCards([
      { type: "accommodation", id: "room" }, { type: "service", id: "besedki-green" },
      { type: "service", id: "banketnye-zaly-large-hall" }, { type: "service", id: "banya" },
      { type: "service", id: "uslugi" }, { type: "event", id: "demo" }, { type: "event", id: "partial" },
    ]);
    assert.match(home.photo!, /\/house-oaks\.jpg$/);
    assert.match(home.telegram!.text, /Стандартное размещение — 2 гостя\.\nМаксимальное размещение — 3 гостя\.\nДополнительное место — 1\s500 ₽\/сутки\./u);
    assert.deepEqual(home.telegram!.actions.map(({ kind }) => kind), ["details", "dates"]);
    assert.equal(home.telegram!.actions[0].path, "/miniapp/prozhivanie/room");
    assert.match(gazebo.telegram!.text, /до 25 гостей\nОбъект №16/u);
    assert.deepEqual(gazebo.telegram!.actions.at(-1), { kind: "map", path: "/miniapp/karta" });
    assert.equal(gazebo.photo, undefined);
    assert.match(hall.telegram!.text, /до 120 гостей\nОбъект №22/u);
    assert.match(bath.photo!, /\/bath-complex\.jpg$/);
    assert.match(service.photo!, /\/oak-forest\.avif$/);
    for (const card of [bath, service]) {
      assert.doesNotMatch(card.telegram!.text, /Вместимость|Участие/u);
      assert.deepEqual(card.telegram!.actions.map(({ kind }) => kind), ["details"]);
    }
    assert.match(event.telegram!.text, /15 января 2099 · 17:30\nУчастие · 1[\s\u00A0]250,50 ₽/u);
    assert.deepEqual(event.telegram!.actions, [
      { kind: "event", path: "/miniapp/meropriyatiya/event/demo" },
      { kind: "events", path: "/miniapp/meropriyatiya" },
    ]);
    assert.match(event.photo!, /\/photo\.jpg$/);
    assert.equal(partial.photo, undefined);
    assert.match(partial.telegram!.text, /📅 15 января 2099$/u);
    await assert.rejects(resolveCards([{ type: "event", id: "archived" }]), { code: "invalid_card" });
    await assert.rejects(resolveCards([{ type: "registration", id: "demo" }]), { code: "invalid_card" });
  } finally {
    if (key === undefined) delete process.env.ASSISTANT_EVENTS_KEY;
    else process.env.ASSISTANT_EVENTS_KEY = key;
  }
});

test("bounds captions without splitting emoji and omits repeated or missing text", () => {
  const card = withTelegramCard({ title: "👩‍👩‍👧‍👦".repeat(200), url: "/banya" }, { description: "🌿".repeat(1300) });
  const caption = card.telegram!;
  assert.ok(caption.text.length <= 1024);
  assert.match(caption.text.slice(0, caption.titleLength), /^(?:👩‍👩‍👧‍👦)+…$/u);
  assert.match(caption.text.slice(caption.titleLength), /^\n\n🌿+…$/u);
  assert.equal(withTelegramCard({ title: "Баня", url: "/banya" }, { description: "баня " }).telegram!.text, "Баня");
});

test("callback accepts only card references and Telegram strips auto-detected links and commands from generated text", () => {
  const answer = { dialogId: crypto.randomUUID(), id: crypto.randomUUID(), requestId: crypto.randomUUID(),
    version: 1, source: "assistant", status: "completed", cards: [{ type: "service", id: "banya" }] };
  assert.ok(callback.safeParse(answer).success);
  assert.equal(callback.safeParse({ ...answer, cards: [{ ...answer.cards[0], title: "<b>Заголовок</b>",
    url: "https://bad.example", commands: ["/reset"] }] }).success, false);
  assert.equal(plainTelegramText("<b>Дата</b> 12.12.2026, https://bad.example/a, пример.рф, x@example.com, @otherbot, /reset@testbot"),
    "<b>Дата</b> 12.12.2026, [ссылка скрыта] [ссылка скрыта], [ссылка скрыта], [ссылка скрыта], [команда скрыта]");
  assert.equal(plainTelegramText("203.0.113.8:8080/a @gif @abcd"), "[ссылка скрыта] [ссылка скрыта] [ссылка скрыта]");
});
