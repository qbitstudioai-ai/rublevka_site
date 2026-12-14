import assert from "node:assert/strict";
import { test } from "@playwright/test";
import { assistantEvents } from "../../lib/server/assistant-events";
import { createEvent, setEventStatus, updateEvent } from "../../lib/server/repo/events";
import { setActivityActive } from "../../lib/server/repo/activities";
import { makeActivity, tempDir } from "./helpers";
import { openDatabase } from "../../db/migrator.mjs";
import { runMigrations } from "../../db/migrator.mjs";
import { getPublishedEventBySlug } from "../../lib/server/repo/events";
import { toEventCardView, toEventView } from "../../lib/server/public-data";
import { join } from "node:path";
import { GET } from "../../app/api/internal/assistant/events/route";
import { GET as miniAppGet, POST as miniAppPost } from "../../app/api/internal/miniapp/route";
import { eventSchema } from "../../lib/server/validation";

test("assistant API reads current published SQLite details and overlapping dates", () => {
  const file = join(tempDir(), "assistant.sqlite");
  let db = openDatabase(file);
  try {
    runMigrations(db);
    const event = {
      slug: "assistant-test", title: "Поход", eventDate: "2099-04-01", endDate: "2099-04-03",
      startTime: "10:00", endTime: "12:00", shortDescription: "Кратко",
      longDescription: "Полное описание", extraInfo: "", heroFit: "cover" as const,
      locationText: null, priceKopecks: null, status: "draft" as const,
      assistantKnowledge: "Уточнение для гостей.\n\nВторой абзац.",
    };
    const id = createEvent(db, event, null);
    const query = new URLSearchParams("from=2099-04-02&to=2099-04-02&q=поход");
    assert.equal(assistantEvents(db, null, query).total, 0);
    setEventStatus(db, id, "published");
    assert.equal(assistantEvents(db, null, query).total, 1);
    assert.doesNotMatch(JSON.stringify(assistantEvents(db, null, query)), /assistantKnowledge/);
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).item?.assistantKnowledge, event.assistantKnowledge);
    const published = getPublishedEventBySlug(db, event.slug)!;
    for (const publicData of [toEventView(published), toEventCardView(published, "2099-04-01")])
      assert.doesNotMatch(JSON.stringify(publicData), /assistantKnowledge|assistant_knowledge|Уточнение для гостей/);
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).item?.longDescription, event.longDescription);
    const activityId = makeActivity(db, id, { title: "Активная услуга", longDescription: "Условия участия" });
    makeActivity(db, id, { title: "Скрытая услуга", isActive: false });
    assert.deepEqual(assistantEvents(db, String(id), new URLSearchParams()).item?.activities.map(({ description }) => description), ["Условия участия"]);
    setActivityActive(db, id, activityId, false);
    assert.deepEqual(assistantEvents(db, String(id), new URLSearchParams()).item?.activities, []);
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).items, undefined);
    updateEvent(db, id, { ...event, status: "published", longDescription: "Обновлено", assistantKnowledge: "Новая справка" }, undefined);
    db.close();
    db = openDatabase(file);
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).item?.longDescription, "Обновлено");
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).item?.assistantKnowledge, "Новая справка");
    updateEvent(db, id, { ...event, status: "published", assistantKnowledge: "" }, undefined);
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).item?.assistantKnowledge, null);
    setEventStatus(db, id, "draft");
    assert.equal(assistantEvents(db, String(id), new URLSearchParams()).item, null);
  } finally { db.close(); }
});

test("the internal event knowledge route rejects absent and invalid authorization", () => {
  const old = process.env.ASSISTANT_EVENTS_KEY;
  process.env.ASSISTANT_EVENTS_KEY = "local-events-test-key";
  try {
    const url = "http://localhost/meropriyatiya/api/internal/assistant/events?id=1";
    assert.equal(GET(new Request(url)).status, 401);
    assert.equal(GET(new Request(url, { headers: { Authorization: "Bearer wrong-key" } })).status, 401);
  } finally {
    if (old === undefined) delete process.env.ASSISTANT_EVENTS_KEY;
    else process.env.ASSISTANT_EVENTS_KEY = old;
  }
});

test("the event knowledge limit counts browser form line endings once", async () => {
  const field = "я".repeat(19998) + "\n" + "я";
  const form = new FormData();
  form.set("assistantKnowledge", field);
  const wire = await new Request("http://localhost", { method: "POST", body: form }).formData();
  const event = {
    title: "Тест лимита", slug: "note-limit", eventDate: "2099-12-01",
    startTime: "10:00", shortDescription: "", locationText: "", status: "draft",
  };
  assert.equal(eventSchema.parse({ ...event, assistantKnowledge: wire.get("assistantKnowledge") }).assistantKnowledge, field);
  assert.equal(eventSchema.safeParse({ ...event, assistantKnowledge: field + "я" }).success, false);
});

test("the Mini App event adapter refuses public calls and gates test registration and payment", async () => {
  const old = process.env.ASSISTANT_EVENTS_KEY;
  const oldMode = process.env.EVENTS_ORIGINAL_TEST;
  process.env.ASSISTANT_EVENTS_KEY = "local-events-test-key";
  process.env.EVENTS_ORIGINAL_TEST = "false";
  try {
    const url = "http://localhost/meropriyatiya/api/internal/miniapp";
    const headers = { host: "localhost", Authorization: "Bearer local-events-test-key" };
    const payment = new URL(url);
    payment.searchParams.set("payment", "b3f2d45a-6994-4fa8-af48-7b77af16c9f3");
    assert.equal((await miniAppGet(new Request(url))).status, 401);
    assert.equal((await miniAppPost(new Request(url, { method: "POST" }))).status, 401);
    assert.equal((await miniAppGet(new Request(payment, { headers }))).status, 404);
    assert.equal((await miniAppPost(new Request(url, { method: "POST", headers }))).status, 403);
    process.env.EVENTS_ORIGINAL_TEST = "true";
    const publicHeaders = { ...headers, host: "rublevka.example" };
    assert.equal((await miniAppGet(new Request(payment, { headers: publicHeaders }))).status, 404);
    assert.equal((await miniAppPost(new Request(url, { method: "POST", headers: publicHeaders }))).status, 403);
  } finally {
    if (old === undefined) delete process.env.ASSISTANT_EVENTS_KEY;
    else process.env.ASSISTANT_EVENTS_KEY = old;
    if (oldMode === undefined) delete process.env.EVENTS_ORIGINAL_TEST;
    else process.env.EVENTS_ORIGINAL_TEST = oldMode;
  }
});
