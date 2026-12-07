import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { db, pool } from "../events/db";
import { assistantRequest } from "./http";
import { cleanupExpired } from "./chat-store";
import { assistantDialogs, assistantMessages, assistantTelegramUpdates } from "./schema";
import { saveSettings } from "./settings";
import { miniAppTelegramHistory, miniAppTelegramMessage } from "./telegram-store";
import { miniAppIdentity, openMiniAppSession } from "./miniapp-session";
import * as miniAppDelivery from "./miniapp-delivery";

const clientKey = "test-telegram-client-key-with-32-characters";
const deliveryKey = "test-telegram-delivery-key-with-32-characters";
const callbackKey = "test-callback-key";
const operatorKey = "test-operator-key";
const identity = (id: string) => ({ userId: id, chatId: id, chatType: "private" });
const first = identity("1053542526");
const second = identity("2053542526");
const actor = randomUUID();
const settings = (telegramEnabled: boolean) => saveSettings(actor, {
  enabled: true, greeting: "Общее приветствие", unavailable: "Недоступен", phone: "",
  telegramEnabled, telegramGreeting: "", telegramUnavailable: "Telegram недоступен",
});

before(async () => {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/rublevka_events_test");
  await migrate(db, { migrationsFolder: "drizzle" });
  Object.assign(process.env, {
    ASSISTANT_CHAT_ENABLED: "true", ASSISTANT_TELEGRAM_ENABLED: "true",
    ASSISTANT_TELEGRAM_CLIENT_KEY: clientKey, ASSISTANT_TELEGRAM_DELIVERY_KEY: deliveryKey,
    ASSISTANT_N8N_CALLBACK_KEY: callbackKey, ASSISTANT_OPERATOR_KEY: operatorKey,
  });
  await settings(true);
});
after(() => pool.end());

async function post(path: string, value: object, key = clientKey) {
  const body = JSON.stringify(value);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const response = await assistantRequest(new Request("http://localhost/api/assistant/v1/" + path, {
    method: "POST", body, headers: { "Content-Type": "application/json",
      "X-Assistant-Timestamp": timestamp,
      "X-Assistant-Signature": createHmac("sha256", key).update(timestamp + "." + body).digest("hex") },
  }), path.split("/"));
  return { status: response.status, data: await response.json() };
}

test("isolates channel identities, deduplicates updates and routes confirmed replies", async () => {
  assert.equal((await post("telegram/session", first, operatorKey)).status, 401);
  assert.equal((await post("telegram/session", { ...first, chatId: second.chatId })).status, 400);
  const created = await post("telegram/session", first);
  assert.equal(created.status, 200);
  const dialogId = created.data.dialogId;
  assert.equal((await post("telegram/session", first)).data.dialogId, dialogId);
  assert.equal((await post("telegram/state", { ...second, dialogId })).status, 404);
  const input = { ...first, dialogId, updateId: "123", text: "Два гостя", context: { path: "/" } };
  const [message, retry] = await Promise.all([post("telegram/message", input), post("telegram/message", input)]);
  assert.equal(message.status, 202);
  assert.equal(retry.status, 202);
  const event = message.data.event;
  assert.deepEqual(event, retry.data.event);
  assert.equal(event.channel, "telegram");
  assert.ok(!JSON.stringify(event).includes(first.chatId));
  assert.equal((await post("telegram/message", { ...input, text: "Другое" })).status, 409);

  const replyId = randomUUID();
  const reply = { dialogId, id: replyId, requestId: event.id, version: 1,
    source: "assistant", status: "completed", text: "Ответ https://bad.example /reset", memory: { need: { adults: 2 } } };
  assert.equal((await post("callback", reply, callbackKey)).status, 200);
  assert.equal((await post("telegram/state", { ...first, dialogId })).data.need.adults, 2);
  assert.equal((await post("telegram/claim", {})).status, 401);
  const { data: { job: reservation } } = await post("telegram/claim", {}, deliveryKey);
  assert.equal(reservation.chatId, undefined);
  assert.equal((await post("telegram/claim", {}, deliveryKey)).data.job, null);
  const { data: { job } } = await post("telegram/start", reservation, deliveryKey);
  assert.equal(job.chatId, first.chatId);
  assert.equal(job.messageId, replyId);
  assert.equal(job.part.text, "Ответ [ссылка скрыта] [команда скрыта]");
  assert.equal((await post("telegram/start", reservation, deliveryKey)).status, 409);
  const ack = { dialogId, messageId: replyId, lease: job.lease, result: "sent" };
  assert.equal((await post("telegram/ack", ack, deliveryKey)).status, 200);
  assert.equal((await post("telegram/ack", ack, deliveryKey)).data.status, "duplicate");
  assert.equal((await post("telegram/message", input)).data.event, null);

  const reset = { ...first, dialogId, updateId: "124" };
  const next = await post("telegram/reset", reset);
  assert.equal(next.status, 200);
  assert.notEqual(next.data.dialogId, dialogId);
  assert.equal((await post("telegram/reset", reset)).data.dialogId, next.data.dialogId);
  assert.equal((await post("telegram/state", { ...first, dialogId })).status, 404);
  assert.equal((await post("telegram/state", { ...first, dialogId: next.data.dialogId })).data.need, null);
  assert.equal((await post("telegram/message", input)).data.status, "duplicate");
  await settings(false);
  assert.equal((await post("telegram/session", first)).status, 503);
});

test("consultation, takeover and close use the same credentials and invalidate prior queued parts", async () => {
  await settings(true);
  const { data: { dialogId } } = await post("telegram/session", second);
  const bound = { ...second, dialogId };
  const { data: { event } } = await post("telegram/message", { ...bound, updateId: "125", text: "Нужна консультация" });
  const consultationId = randomUUID();
  const version = 1;
  const command = () => ({ dialogId, version, id: randomUUID() });
  const replyId = randomUUID();
  const card = { type: "accommodation", id: "cottage" };
  const callback = await post("callback", { ...command(), id: replyId, requestId: event.id, source: "assistant",
    status: "completed", text: "Уточню", cards: [card], consultation: { id: consultationId, question: "Во сколько заезд?" } }, callbackKey);
  assert.equal(callback.status, 200);
  assert.equal((await post("dialog/topic", { ...command(), telegramTopic: "1729" }, operatorKey)).status, 200);
  assert.equal((await post("dialog/state", { dialogId }, operatorKey)).data.channel, "telegram");
  assert.equal((await post("consultation/result", { ...command(), consultationId, result: "Информация получена" }, operatorKey)).status, 200);
  assert.equal((await post("consultation/deliver", { ...command(), consultationId, text: "Ответ администратора" }, callbackKey)).status, 200);

  const reserve = async () => (await post("telegram/claim", {}, deliveryKey)).data.job;
  const claim = async () => {
    const reservation = await reserve();
    return reservation && (await post("telegram/start", reservation, deliveryKey)).data.job;
  };
  const ack = (job: { messageId: string; lease: string }, result: string, retryAfter?: number) =>
    post("telegram/ack", { dialogId, messageId: job.messageId, lease: job.lease, result, retryAfter }, deliveryKey);
  const text = await claim();
  assert.equal(text.part.text, "Уточню");
  assert.equal((await ack(text, "retry", 12)).status, 200);
  assert.equal((await ack(text, "retry", 12)).data.status, "duplicate");
  assert.equal(await claim(), null);
  await db.update(assistantMessages).set({ telegramAvailableAt: new Date(0) }).where(and(
    eq(assistantMessages.dialogId, dialogId), eq(assistantMessages.id, replyId)));
  const retried = await claim();
  assert.equal(retried.messageId, replyId);
  assert.notEqual(retried.lease, text.lease);
  assert.equal((await ack(retried, "sent")).status, 200);
  const photo = await claim();
  assert.match(photo.part.photo, /^\//);
  assert.match(photo.part.text, /Стандартное размещение — 2 гостя\.\nМаксимальное размещение — 3 гостя\./u);
  assert.ok(photo.part.titleLength > 0);
  assert.deepEqual(photo.part.actions, [
    { kind: "details", path: "/miniapp/prozhivanie/cottage" },
    { kind: "dates", path: "/miniapp/bronirovanie?room=cottage" },
  ]);
  const history = await miniAppTelegramHistory(second.userId, "test-miniapp-history-key");
  assert.deepEqual(Object.keys(history.messages.find(({ id }) => id === replyId)!.cards[0]).sort(), ["photo", "title", "url"]);
  assert.equal((await ack(photo, "photo_rejected")).status, 200);
  const fallback = await claim();
  assert.equal(fallback.part.photo, undefined);
  assert.equal(fallback.part.url, "/prozhivanie/cottage");
  const { photo: rejectedPhoto, ...textPart } = photo.part;
  assert.match(rejectedPhoto, /^\//);
  assert.deepEqual(fallback.part, textPart);
  assert.equal((await ack(fallback, "sent")).status, 200);
  const reserved = await reserve();
  assert.ok(reserved);
  const takeover = await post("operator", { ...command(), action: "takeover" }, operatorKey);
  assert.equal(takeover.data.version, 2);
  assert.equal((await post("telegram/start", reserved, deliveryKey)).data.error, "stale_delivery");
  assert.equal(await claim(), null);
  assert.equal((await post("callback/staff", { ...command(), version: 2, requestId: null, source: "staff",
    status: "completed", text: "Менеджер на связи" }, operatorKey)).status, 200);
  const staff = await claim();
  assert.equal(staff.chatId, second.chatId);
  assert.equal(staff.part.text, "Менеджер на связи");
  assert.equal((await ack(staff, "sent")).status, 200);
  assert.equal((await post("operator", { ...command(), version: 2, action: "release" }, operatorKey)).data.owner, "assistant");
  assert.equal((await post("operator", { ...command(), version: 3, action: "close" }, operatorKey)).data.closed, true);
  assert.equal(await claim(), null);
  const state = await post("telegram/state", bound);
  assert.ok(!("consultations" in state.data));
  assert.ok(!("telegramTopic" in state.data));
  await db.update(assistantDialogs).set({ expiresAt: new Date(0) }).where(eq(assistantDialogs.id, dialogId));
  await db.update(assistantTelegramUpdates).set({ expiresAt: new Date(0) }).where(eq(assistantTelegramUpdates.updateId, "125"));
  await cleanupExpired();
  assert.equal((await db.select().from(assistantDialogs).where(eq(assistantDialogs.id, dialogId))).length, 0);
  assert.equal((await db.select().from(assistantTelegramUpdates).where(eq(assistantTelegramUpdates.updateId, "125"))).length, 0);
});

test("Mini App dispatch shares Telegram history and cannot be duplicated or rebound", async () => {
  const guest = identity("3053542526");
  const other = identity("4053542526");
  const { data: { dialogId } } = await post("telegram/session", guest);
  const input = { dialogId, id: randomUUID(), text: "Два гостя", context: { path: "/prozhivanie" } };
  await assert.rejects(() => miniAppTelegramMessage(other.userId, input, clientKey), { code: "dialog_changed" });
  assert.equal((await miniAppTelegramHistory(other.userId, clientKey)).dialogId, null);
  const simultaneous = await Promise.all([
    miniAppTelegramMessage(guest.userId, input, clientKey),
    miniAppTelegramMessage(guest.userId, input, clientKey),
  ]);
  assert.deepEqual(simultaneous[0], simultaneous[1]);
  const [queued] = simultaneous;
  const [stored] = await db.select().from(assistantTelegramUpdates).where(eq(assistantTelegramUpdates.messageId, queued.id));
  assert.ok(stored.miniAppDelivery && "body" in stored.miniAppDelivery);
  const dispatched = JSON.parse(stored.miniAppDelivery.body);
  assert.equal(dispatched.dialogId, dialogId);
  assert.equal(dispatched.event.context.type, "accommodations");
  assert.equal((await post("telegram/state", { ...guest, dialogId })).data.history.length, 1);
  const replyId = randomUUID();
  assert.equal((await post("callback", { dialogId, id: replyId, requestId: dispatched.id, version: 1,
    source: "assistant", status: "completed", text: "Ответ ИИ" }, callbackKey)).status, 200);
  const snapshot = await miniAppTelegramHistory(guest.userId, clientKey);
  assert.equal(snapshot.dialogId, dialogId);
  assert.equal(snapshot.messages.find(({ id }) => id === replyId)?.text, "Ответ ИИ");
  assert.equal(snapshot.messages.find(({ id }) => id === queued.id)?.delivery, "accepted");
  // Reading from Mini App must not acknowledge or duplicate Telegram delivery.
  const { data: { job: reservation } } = await post("telegram/claim", {}, deliveryKey);
  assert.equal(reservation.messageId, replyId);
  const { data: { job } } = await post("telegram/start", reservation, deliveryKey);
  assert.equal(job.chatId, guest.chatId);
  assert.equal((await post("telegram/ack", { ...reservation, lease: job.lease, result: "sent" }, deliveryKey)).status, 200);
  assert.equal((await post("telegram/claim", {}, deliveryKey)).data.job, null);
  assert.equal((await post("operator", { dialogId, id: randomUUID(), version: 1, action: "takeover" }, operatorKey)).status, 200);
  assert.equal((await post("callback/staff", { dialogId, id: randomUUID(), requestId: null, version: 2,
    source: "staff", status: "completed", text: "Ответ сотрудника" }, operatorKey)).status, 200);
  const staff = await miniAppTelegramHistory(guest.userId, clientKey);
  assert.equal(staff.owner, "staff");
  assert.equal(staff.messages.at(-1)?.text, "Ответ сотрудника");
  const reset = await post("telegram/reset", { ...guest, dialogId, updateId: "126" });
  assert.equal((await miniAppTelegramHistory(guest.userId, clientKey)).dialogId, reset.data.dialogId);
  await assert.rejects(() => miniAppTelegramMessage(guest.userId, { ...input, id: randomUUID() }, clientKey), { code: "dialog_changed" });
});

test("Mini App recovers a committed message and replays the same bytes after a lost acknowledgement", async () => {
  const guest = identity("6053542526");
  const { data: { dialogId } } = await post("telegram/session", guest);
  const input = { dialogId, id: randomUUID(), text: "Два гостя", context: { path: "/" } };
  const queued = await miniAppTelegramMessage(guest.userId, input, clientKey);
  assert.equal(queued.status, "queued");
  const received = new Map<string, string>();
  const requests: string[] = [];
  const endpoint = { target: new URL("https://example.invalid/fixture"), secret: "isolated-test-key" };
  const receiver: typeof fetch = async (_url, init) => {
    const body = String(init?.body);
    const id = new Headers(init?.headers).get("idempotency-key")!;
    const event = JSON.parse(body);
    assert.equal(event.id, id);
    requests.push(body);
    if (!received.has(id)) {
      received.set(id, body);
      throw new Error("Lost HTTP acknowledgement after commit");
    }
    return new Response(null, { status: 202 });
  };
  // A new sender starts from PostgreSQL without an in-memory enqueue or a browser retry.
  await Promise.all([miniAppDelivery.runMiniAppDelivery(endpoint, receiver), miniAppDelivery.runMiniAppDelivery(endpoint, receiver)]);
  assert.equal(requests.length, 1);
  assert.equal((await miniAppTelegramMessage(guest.userId, input, clientKey)).status, "uncertain");
  await db.update(assistantTelegramUpdates).set({ miniAppDue: new Date(0) })
    .where(eq(assistantTelegramUpdates.messageId, queued.id));
  await miniAppDelivery.runMiniAppDelivery(endpoint, receiver);
  assert.equal(requests.length, 2);
  assert.equal(requests[0], requests[1]);
  assert.equal(received.size, 1);
  assert.equal(JSON.parse(requests[1]).version, 1);
  assert.equal(JSON.parse(requests[1]).dialogId, dialogId);
  const snapshot = await miniAppTelegramHistory(guest.userId, clientKey);
  assert.equal(snapshot.messages[0]?.delivery, "accepted");
  assert.equal(snapshot.messages.length, 1);
});

test("Mini App distinguishes a retryable outage from refusal and cancels across versions", async () => {
  const guest = identity("7053542526");
  const { data: { dialogId } } = await post("telegram/session", guest);
  const input = (text: string) => ({ dialogId, id: randomUUID(), text, context: { path: "/" } });
  const endpoint = { target: new URL("https://example.invalid/fixture"), secret: "isolated-test-key" };
  const first = input("Проверка временной ошибки");
  const queued = await miniAppTelegramMessage(guest.userId, first, clientKey);
  const due = (id: string) => db.update(assistantTelegramUpdates).set({ miniAppDue: new Date(0) })
    .where(eq(assistantTelegramUpdates.messageId, id));
  await miniAppDelivery.runMiniAppDelivery(endpoint, async () => new Response(null, { status: 503 }));
  assert.equal((await miniAppTelegramMessage(guest.userId, first, clientKey)).status, "retrying");
  await due(queued.id);
  await miniAppDelivery.runMiniAppDelivery(endpoint, async () => new Response(null, { status: 403 }));
  assert.equal((await miniAppTelegramMessage(guest.userId, first, clientKey)).status, "failed");
  const [failed] = await db.select().from(assistantTelegramUpdates).where(eq(assistantTelegramUpdates.messageId, queued.id));
  assert.equal(failed.miniAppDue, null);
  assert.deepEqual(failed.miniAppDelivery, { status: "failed" });

  const next = input("Отменяем при перехвате");
  await miniAppTelegramMessage(guest.userId, next, clientKey);
  await post("operator", { dialogId, id: randomUUID(), version: 1, action: "takeover" }, operatorKey);
  assert.equal((await miniAppTelegramMessage(guest.userId, next, clientKey)).status, "cancelled");
  const closing = input("Отменяем при сбросе");
  await miniAppTelegramMessage(guest.userId, closing, clientKey);
  await post("telegram/reset", { ...guest, dialogId, updateId: "127" });
  assert.equal((await miniAppTelegramMessage(guest.userId, closing, clientKey)).status, "cancelled");
  let posts = 0;
  await miniAppDelivery.runMiniAppDelivery(endpoint, async () => { posts++; return new Response(null, { status: 200 }); });
  assert.equal(posts, 0);
});

test("Mini App enforces the attempt limit and never starts a delivery after the request deadline", async () => {
  const guest = identity("8053542526");
  const { data: { dialogId } } = await post("telegram/session", guest);
  const endpoint = { target: new URL("https://example.invalid/fixture"), secret: "isolated-test-key" };
  const input = (text: string) => ({ dialogId, id: randomUUID(), text, context: { path: "/" } });
  const first = input("Временная недоступность");
  const queued = await miniAppTelegramMessage(guest.userId, first, clientKey);
  let posts = 0;
  const unavailable: typeof fetch = async () => { posts++; return new Response(null, { status: 503 }); };
  for (let attempt = 0; attempt < 4; attempt++) {
    await miniAppDelivery.runMiniAppDelivery(endpoint, unavailable);
    await db.update(assistantTelegramUpdates).set({ miniAppDue: new Date(0) }).where(and(
      eq(assistantTelegramUpdates.messageId, queued.id),
      sql`${assistantTelegramUpdates.miniAppDue} is not null`,
    ));
  }
  assert.equal(posts, 3);
  assert.equal((await miniAppTelegramMessage(guest.userId, first, clientKey)).status, "failed");
  const second = input("Запрос, переживший перезапуск");
  const overdue = await miniAppTelegramMessage(guest.userId, second, clientKey);
  // Simulate process loss after leasing the job and downtime past the answer window.
  await db.update(assistantTelegramUpdates).set({ miniAppDue: new Date(0), miniAppDelivery: sql`${assistantTelegramUpdates.miniAppDelivery} ||
    '{"status":"sending","deadline":0,"attempts":1}'::jsonb` }).where(eq(assistantTelegramUpdates.messageId, overdue.id));
  await miniAppDelivery.runMiniAppDelivery(endpoint, unavailable);
  assert.equal(posts, 3);
  assert.equal((await miniAppTelegramMessage(guest.userId, second, clientKey)).status, "unconfirmed");
  const [receipt] = await db.select().from(assistantTelegramUpdates).where(eq(assistantTelegramUpdates.messageId, overdue.id));
  assert.equal(receipt.miniAppDue, null);
  assert.ok(receipt.miniAppDelivery && !("body" in receipt.miniAppDelivery));
});

test("Mini App stores an HTTP acknowledgement even if cleanup sees the deadline before the active lease ends", async () => {
  const guest = identity("9053542526");
  const { data: { dialogId } } = await post("telegram/session", guest);
  const endpoint = { target: new URL("https://example.invalid/fixture"), secret: "isolated-test-key" };
  const input = { dialogId, id: randomUUID(), text: "Подтверждённое сообщение", context: { path: "/" } };
  const queued = await miniAppTelegramMessage(guest.userId, input, clientKey);
  let duplicate = false;
  await miniAppDelivery.runMiniAppDelivery(endpoint, async () => {
    await db.update(assistantTelegramUpdates).set({ miniAppDelivery: sql`${assistantTelegramUpdates.miniAppDelivery} ||
      '{"deadline":0}'::jsonb` }).where(eq(assistantTelegramUpdates.messageId, queued.id));
    await miniAppDelivery.runMiniAppDelivery(endpoint, async () => { duplicate = true; return new Response(null, { status: 202 }); });
    return new Response(null, { status: 202 });
  });
  assert.equal(duplicate, false);
  assert.equal((await miniAppTelegramMessage(guest.userId, input, clientKey)).status, "accepted");
});

test("Mini App sessions reject replay, wrong browser cookie and mismatched launch proof", async () => {
  const now = Math.floor(Date.now() / 1000);
  const launch = { userId: "5053542526", proof: "a".repeat(64), issued: now };
  const opened = await Promise.allSettled([openMiniAppSession(launch, undefined, now), openMiniAppSession(launch, undefined, now)]);
  const token = opened.find((entry) => entry.status === "fulfilled")?.value?.token;
  assert.ok(token);
  assert.equal(opened.filter((entry) => entry.status === "rejected").length, 1);
  assert.equal(await openMiniAppSession(launch, token, now), null);
  assert.equal(await miniAppIdentity(token, launch.proof), launch.userId);
  await assert.rejects(() => miniAppIdentity(token, "b".repeat(64)), { code: "session_required" });
  await assert.rejects(() => miniAppIdentity("z".repeat(43), launch.proof), { code: "session_required" });
  const next = await openMiniAppSession({ ...launch, proof: "c".repeat(64) }, token, now);
  assert.ok(next?.token);
  await assert.rejects(() => miniAppIdentity(token, launch.proof), { code: "session_required" });
  await assert.rejects(() => openMiniAppSession(launch, undefined, now), { code: "launch_used" });
  await assert.rejects(() => openMiniAppSession({ ...launch, proof: "d".repeat(64), issued: now - 300 }, undefined, now),
    { code: "launch_expired" });
});

test("migration preserves existing browser dialogs, history, receipts and assistant settings", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rublevka-assistant-migration-"));
  const database = "rublevka_migration_" + randomUUID().replaceAll("-", "");
  const url = new URL(process.env.DATABASE_URL!);
  await pool.query(`CREATE DATABASE ${database}`);
  url.pathname = "/" + database;
  const legacy = new Pool({ connectionString: url.href });
  try {
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
    journal.entries = journal.entries.filter(({ idx }: { idx: number }) => idx < 7);
    await mkdir(join(directory, "meta"));
    await writeFile(join(directory, "meta", "_journal.json"), JSON.stringify(journal));
    for (const { tag } of journal.entries) await writeFile(join(directory, tag + ".sql"), await readFile(join("drizzle", tag + ".sql")));
    const legacyDb = drizzle(legacy);
    await migrate(legacyDb, { migrationsFolder: directory });
    const dialogId = randomUUID();
    const messageId = randomUUID();
    await legacy.query("INSERT INTO assistant_dialogs (id, session_hash, summary, expires_at) VALUES ($1, 'old', 'Память', now() + interval '1 day')", [dialogId]);
    await legacy.query("INSERT INTO assistant_messages (id, dialog_id, source, text, version, status) VALUES ($1, $2, 'guest', 'История', 1, 'complete')",
      [messageId, dialogId]);
    await legacy.query("INSERT INTO assistant_receipts (id, dialog_id, kind) VALUES ($1, $2, 'guest')", [messageId, dialogId]);
    await legacy.query("INSERT INTO assistant_settings (id, enabled, unavailable) VALUES (1, true, 'Недоступен')");
    await migrate(legacyDb, { migrationsFolder: "drizzle" });
    const [dialog] = await legacyDb.select().from(assistantDialogs).where(eq(assistantDialogs.id, dialogId));
    const [message] = await legacyDb.select().from(assistantMessages).where(eq(assistantMessages.id, messageId));
    assert.equal(dialog.channel, "web");
    assert.equal(dialog.telegramChatId, null);
    assert.equal(dialog.summary, "Память");
    assert.equal(message.text, "История");
    assert.deepEqual((await legacy.query("SELECT enabled, telegram_enabled FROM assistant_settings")).rows,
      [{ enabled: true, telegram_enabled: false }]);
    assert.equal((await legacy.query("SELECT kind FROM assistant_receipts WHERE id = $1", [messageId])).rows[0].kind, "guest");
  } finally {
    await legacy.end();
    await pool.query(`DROP DATABASE ${database}`);
    await rm(directory, { recursive: true, force: true });
  }
});
