import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { asc, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "../events/db";
import { acceptGuest, acknowledge, cleanupExpired, operate, readDialog, readMessages, receive, session, storeBrowserInput } from "./chat-store";
import { assistantRequest } from "./http";
import { assistantContactDeliveries as deliveries, assistantLeadContacts, assistantTelegramUpdates } from "./schema";
import { saveSettings } from "./settings";
import { miniAppTelegramHistory, miniAppTelegramMessage } from "./telegram-store";
import { runMiniAppDelivery } from "./miniapp-delivery";
import { contactWebhookConfiguration, runContactDelivery } from "./contact-delivery";

const operator = "a".repeat(64), delivery = "b".repeat(64), client = "c".repeat(64);
const context = { route: "/", type: "home", id: null, stay: null };
const input = (text: string) => ({ id: randomUUID(), text, context: { path: "/" } });
const rowsFor = (leadId: string) => db.select().from(deliveries).where(eq(deliveries.leadId, leadId)).orderBy(asc(deliveries.sequence));
const endpoint = { target: new URL("https://example.invalid/fixture"), secret: "isolated-test-key" };

function assertEnvelope(row: typeof deliveries.$inferSelect, lead: { dialogId: string; leadId: string; version: number },
  channel: "web" | "telegram", contact: "ready" | "invalid") {
  assert.ok(row.body);
  assert.deepEqual(JSON.parse(row.body), { protocol: "1", ingress: "contact", channel,
    ...lead, id: row.id, contact });
}

before(async () => {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/rublevka_events_test");
  await migrate(db, { migrationsFolder: "drizzle" });
  Object.assign(process.env, {
    ASSISTANT_CHAT_ENABLED: "true", ASSISTANT_TELEGRAM_ENABLED: "true", ASSISTANT_OPERATOR_KEY: operator,
    ASSISTANT_TELEGRAM_CLIENT_KEY: client, ASSISTANT_TELEGRAM_DELIVERY_KEY: "d".repeat(64),
    ASSISTANT_N8N_CALLBACK_KEY: "e".repeat(64), ASSISTANT_LEAD_DELIVERY_KEY: delivery,
    ASSISTANT_LEAD_PHONE_KEY: "19".repeat(32), ASSISTANT_LEAD_RETENTION_MINUTES: "30",
  });
  await saveSettings(randomUUID(), { enabled: true, greeting: "", unavailable: "Недоступен", phone: "", telegramEnabled: true });
});
after(() => pool.end());

async function post(path: string, value: object, key = operator, signedPath = path) {
  const body = JSON.stringify(value);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const response = await assistantRequest(new Request("http://localhost/api/assistant/v1/" + path, {
    method: "POST", body, headers: { "Content-Type": "application/json", "X-Assistant-Timestamp": timestamp,
      "X-Assistant-Signature": createHmac("sha256", key).update(timestamp + "." +
        (signedPath.startsWith("lead/") ? "/api/assistant/v1/" + signedPath + "." : "") + body).digest("hex") },
  }), path.split("/"));
  return { status: response.status, data: await response.json() };
}

test("WEB contact requires a delivered notice, explicit approval, and a separate delivery key", async () => {
  const { token } = await session(undefined, false);
  const first = await acceptGuest(token, input("Готов оформить заявку"), context);
  assert.ok(first);
  const dialogId = first.dialogId;
  const noticeMessageId = randomUUID(), leadId = randomUUID(), notificationId = randomUUID();
  const lead = { dialogId, leadId, version: 1 };
  const outbound = { ...lead, notificationId, text: "Связаться с гостем +44 20 7946 0958" };
  assert.equal((await post("lead/begin", { ...lead, noticeMessageId })).data.status, "waiting");
  await receive({ dialogId, id: noticeMessageId, requestId: first.id, version: 1, source: "assistant", status: "completed",
    text: "Телефон можно предоставить добровольно, чтобы администратор связался по заявке.", leadNoticeId: leadId, cards: [] }, []);
  await assert.rejects(acceptGuest(token, input("+1 202 555 0100"), context), { code: "contact_notice_pending" });
  await acknowledge(token, [noticeMessageId]);
  const invalid = input("+0000000000");
  assert.deepEqual(await storeBrowserInput(token, invalid, context), { contact: "invalid" });
  assert.equal(await storeBrowserInput(token, invalid, context), null);
  const invalidEvents = await rowsFor(leadId);
  assert.equal(invalidEvents.length, 1);
  assertEnvelope(invalidEvents[0], lead, "web", "invalid");
  assert.equal((await post("lead/status", lead)).data.status, "invalid");
  const feedback = { ...lead, id: randomUUID(), expectedStatus: "invalid", text: "Уточните телефон +44 20 7946 0958" };
  assert.equal((await post("lead/feedback", feedback)).data.status, "accepted");
  assert.equal((await post("lead/feedback", feedback)).data.status, "duplicate");
  assert.equal((await readMessages(token)).messages.find(({ id }) => id === feedback.id)?.text, "Уточните телефон [скрыто]");
  assert.equal(await acceptGuest(token, input("+1 202 555 0100"), context), null);
  assertEnvelope((await rowsFor(leadId))[1], lead, "web", "ready");
  assert.equal((await post("lead/status", lead)).data.status, "ready");
  assert.equal((await post("lead/feedback", { ...feedback, id: randomUUID() })).data.error, "lead_status_changed");
  assert.equal((await post("lead/cancel", lead, operator, "lead/status")).status, 401);
  assert.ok(!JSON.stringify(await readDialog(dialogId)).includes("555 0100"));
  const [stored] = await db.select().from(assistantLeadContacts).where(eq(assistantLeadContacts.leadId, leadId));
  assert.ok(stored.phoneCiphertext && !stored.phoneCiphertext.includes("2025550100"));
  assert.equal((await post("lead/contact", outbound, delivery)).status, 409);
  assert.equal((await post("lead/approve", { ...lead, notificationId })).data.status, "approved");
  assert.equal((await post("lead/contact", outbound)).status, 401);
  assert.equal((await post("lead/contact", { ...outbound, notificationId: randomUUID() }, delivery)).status, 409);
  assert.deepEqual((await post("lead/contact", outbound, delivery)).data, { phone: "+12025550100", text: "Связаться с гостем [скрыто]" });
  const replacementId = randomUUID();
  assert.equal((await post("lead/approve", { ...lead, notificationId: replacementId })).status, 409);
  assert.equal((await post("lead/approve", { ...lead, notificationId: replacementId, replaceNotificationId: notificationId })).status, 200);
  assert.equal((await post("lead/contact", outbound, delivery)).status, 409);
  assert.equal((await post("lead/contact", { ...outbound, notificationId: replacementId }, delivery)).data.phone, "+12025550100");
  assert.equal((await post("lead/cancel", lead)).data.status, "cancelled");
  assert.equal((await post("lead/begin", { ...lead, noticeMessageId })).data.status, "cancelled");
  assert.equal((await post("lead/contact", outbound, delivery)).status, 409);
  assert.equal((await db.select().from(assistantLeadContacts).where(eq(assistantLeadContacts.leadId, leadId)))[0].phoneCiphertext, null);
  const expiredId = randomUUID();
  await post("lead/begin", { ...lead, leadId: expiredId, noticeMessageId: randomUUID() });
  await db.update(assistantLeadContacts).set({ expiresAt: new Date(0) }).where(eq(assistantLeadContacts.leadId, expiredId));
  await cleanupExpired();
  assert.equal((await db.select().from(assistantLeadContacts).where(eq(assistantLeadContacts.leadId, expiredId))).length, 0);
  await session(token, true);
  assert.equal((await db.select().from(assistantLeadContacts).where(eq(assistantLeadContacts.leadId, leadId))).length, 0);
});

test("Telegram captures a Russian number without emitting a model event and removes it on version change", async () => {
  const identity = { chatId: "900000021", userId: "900000021", chatType: "private" };
  const { data: { dialogId } } = await post("telegram/session", identity, client);
  const message = (updateId: string, text: string) => ({ ...identity, dialogId, updateId, text });
  const { data: { event } } = await post("telegram/message", message("7800001", "Хочу оформить заявку"), client);
  const noticeMessageId = randomUUID(), leadId = randomUUID();
  const lead = { dialogId, leadId, version: 1 };
  await post("lead/begin", { ...lead, noticeMessageId });
  await receive({ dialogId, id: noticeMessageId, requestId: event.id, version: 1, source: "assistant", status: "completed",
    text: "Телефон добровольный, его получит администратор для связи по заявке.", leadNoticeId: leadId, cards: [] }, []);
  const reservation = (await post("telegram/claim", {}, "d".repeat(64))).data.job;
  const { lease } = (await post("telegram/start", reservation, "d".repeat(64))).data.job;
  assert.equal((await post("telegram/ack", { dialogId, messageId: noticeMessageId, lease, result: "sent" }, "d".repeat(64))).status, 200);
  assert.equal((await post("telegram/message", message("7800003", "+0000000000"), client)).data.event, null);
  const attempt = message("7800002", "8 (800) 555-35-35");
  const accepted = await post("telegram/message", attempt, client);
  assert.equal(accepted.data.event, null);
  assert.equal("contact" in accepted.data, false);
  assert.equal((await post("telegram/message", attempt, client)).data.event, null);
  const captured = await rowsFor(leadId);
  assert.equal(captured.length, 2);
  assertEnvelope(captured[0], lead, "telegram", "invalid");
  assertEnvelope(captured[1], lead, "telegram", "ready");
  const notificationId = randomUUID();
  const outbound = { ...lead, notificationId, text: "Заявка гостя" };
  await post("lead/approve", { ...lead, notificationId });
  assert.deepEqual((await post("lead/contact", outbound, delivery)).data, { phone: "+78005553535", text: "Заявка гостя" });
  await operate({ dialogId, id: randomUUID(), version: 1, action: "takeover" });
  assert.equal((await rowsFor(leadId)).length, 0);
  assert.equal((await post("lead/contact", outbound, delivery)).status, 409);
  assert.equal((await db.select().from(assistantLeadContacts).where(eq(assistantLeadContacts.leadId, leadId))).length, 0);
  await cleanupExpired();
});

test("Mini App follows the same delivered notice before capturing a phone outside the transcript", async () => {
  const identity = { chatId: "900000022", userId: "900000022", chatType: "private" };
  const { data: { dialogId } } = await post("telegram/session", identity, client);
  const queued = await miniAppTelegramMessage(identity.userId, { ...input("Хочу оформить заявку"), dialogId }, client);
  const lead = { dialogId, leadId: randomUUID(), version: 1 };
  const notice = randomUUID();
  await post("lead/begin", { ...lead, noticeMessageId: notice });
  await receive({ dialogId, id: notice, requestId: queued.id, version: 1, source: "assistant", status: "completed",
    text: "Телефон можно оставить добровольно. Его получит администратор для связи по заявке.", leadNoticeId: lead.leadId, cards: [] }, []);
  const number = { ...input("8 (800) 555-35-35"), dialogId };
  await miniAppTelegramHistory(identity.userId, client);
  await assert.rejects(() => miniAppTelegramMessage(identity.userId, number, client), { code: "contact_notice_pending" });
  const { data: { job: reservation } } = await post("telegram/claim", {}, "d".repeat(64));
  const { data: { job } } = await post("telegram/start", reservation, "d".repeat(64));
  await post("telegram/ack", { ...reservation, lease: job.lease, result: "sent" }, "d".repeat(64));
  const invalid = { ...input("+0000000000"), dialogId };
  assert.equal((await miniAppTelegramMessage(identity.userId, invalid, client)).contact, "invalid");
  const contact = await miniAppTelegramMessage(identity.userId, number, client);
  assert.equal(contact.contact, "ready");
  assert.equal((await miniAppTelegramMessage(identity.userId, invalid, client)).status, "cancelled");
  assert.deepEqual(await miniAppTelegramMessage(identity.userId, number, client), contact);
  const [receipt] = await db.select().from(assistantTelegramUpdates).where(eq(assistantTelegramUpdates.messageId, contact.id));
  assert.equal(receipt.miniAppDue, null);
  const captured = await rowsFor(lead.leadId);
  assert.equal(captured.length, 2);
  assertEnvelope(captured[0], lead, "telegram", "invalid");
  assertEnvelope(captured[1], lead, "telegram", "ready");
  assert.equal(captured[1].id, contact.id);
  assert.equal((await miniAppTelegramHistory(identity.userId, client)).contactDelivery?.status, "queued");
  let delivered = 0;
  await runMiniAppDelivery(endpoint, async () => { delivered++; return new Response(null, { status: 202 }); });
  assert.equal(delivered, 0);
  const serialized = JSON.stringify(await miniAppTelegramHistory(identity.userId, client));
  assert.ok(!serialized.includes("555-35-35"));
  assert.equal((await post("lead/status", lead)).data.status, "ready");
  const [storedLead] = await db.select().from(assistantLeadContacts).where(eq(assistantLeadContacts.leadId, lead.leadId));
  await db.update(assistantLeadContacts).set({ expiresAt: new Date(0) }).where(eq(assistantLeadContacts.leadId, lead.leadId));
  assert.equal((await miniAppTelegramMessage(identity.userId, number, client)).status, "cancelled");
  await db.update(assistantLeadContacts).set({ expiresAt: storedLead.expiresAt }).where(eq(assistantLeadContacts.leadId, lead.leadId));
  assert.equal((await post("lead/cancel", lead)).status, 200);
  assert.equal((await post("lead/begin", { ...lead, leadId: randomUUID(), noticeMessageId: randomUUID() })).status, 200);
  await runContactDelivery(endpoint, async () => {
    delivered++;
    return new Response(null, { status: 202 });
  });
  assert.equal(delivered, 0);
  assert.equal((await miniAppTelegramMessage(identity.userId, number, client)).status, "cancelled");
  assert.equal((await miniAppTelegramHistory(identity.userId, client)).contactDelivery, null);
});

async function browserLead() {
  const { token } = await session(undefined, false);
  const first = await acceptGuest(token, input("Готов оставить контакт"), context);
  assert.ok(first);
  const lead = { dialogId: first.dialogId, leadId: randomUUID(), version: 1 };
  const notice = randomUUID();
  assert.equal((await post("lead/begin", { ...lead, noticeMessageId: notice })).status, 200);
  await receive({ dialogId: lead.dialogId, id: notice, requestId: first.id, version: 1, source: "assistant", status: "completed",
    text: "Телефон можно оставить добровольно для связи по заявке.", leadNoticeId: lead.leadId, cards: [] }, []);
  await acknowledge(token, [notice]);
  return { token, lead };
}

function makeDue(id: string) {
  return db.update(deliveries).set({ dueAt: new Date(0) }).where(eq(deliveries.id, id));
}

test("contact delivery serializes the same lead and retries a transient response after the remote lock", async () => {
  const { token, lead } = await browserLead();
  await storeBrowserInput(token, input("+0000000000"), context);
  await storeBrowserInput(token, input("+0000000001"), context);
  const [first, second] = await rowsFor(lead.leadId);
  assert.notEqual(first.id, second.id);
  const requests: { body: unknown; id: string | null }[] = [];
  let markStarted!: () => void;
  let release!: () => void;
  const started = new Promise<void>((resolve) => { markStarted = resolve; });
  const wait = new Promise<void>((resolve) => { release = resolve; });
  const downstream: typeof fetch = async (_url, init) => {
    requests.push({ body: init?.body, id: new Headers(init?.headers).get("idempotency-key") });
    if (requests.length === 1) {
      markStarted();
      await wait;
      return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 200 });
  };
  const attempt = runContactDelivery(endpoint, downstream);
  await Promise.race([started, attempt]);
  try {
    assert.equal(requests.length, 1);
    await runContactDelivery(endpoint, downstream);
    assert.equal(requests.length, 1);
  } finally { release(); }
  await attempt;
  const [retrying] = await rowsFor(lead.leadId);
  assert.equal(retrying.status, "retrying");
  assert.ok(retrying.dueAt && retrying.dueAt.getTime() > Date.now() + 125_000);
  await makeDue(first.id);
  await runContactDelivery(endpoint, downstream);
  await runContactDelivery(endpoint, downstream);
  assert.deepEqual(requests, [
    { body: first.body, id: first.id }, { body: first.body, id: first.id }, { body: second.body, id: second.id },
  ]);
  assert.ok((await rowsFor(lead.leadId)).every((event) => event.status === "accepted" && event.body === null));
  await post("lead/cancel", lead);
});

test("contact replay after lost acknowledgement preserves the same approved notification", async () => {
  const { token, lead } = await browserLead();
  await storeBrowserInput(token, input("+1 202 555 0100"), context);
  const [captured] = await rowsFor(lead.leadId);
  const attempts: string[] = [];
  const notifications = new Set<string>();
  const receiveContact: typeof fetch = async (_url, init) => {
    const body = String(init?.body);
    attempts.push(body);
    const event = JSON.parse(body);
    const notificationId = event.id;
    if (!notifications.has(notificationId)) {
      const approval = { ...lead, notificationId };
      assert.equal((await post("lead/approve", approval)).status, 200);
      assert.equal((await post("lead/contact", { ...approval, text: "Заявка гостя" }, delivery)).status, 200);
      notifications.add(notificationId);
      throw new Error("Lost HTTP acknowledgement after downstream processing");
    }
    return new Response(null, { status: 200 });
  };
  await runContactDelivery(endpoint, receiveContact);
  assert.equal((await rowsFor(lead.leadId))[0].status, "uncertain");
  assert.equal(notifications.size, 1);
  await makeDue(captured.id);
  // A new worker sees the same serialized event in PostgreSQL.
  await runContactDelivery(endpoint, receiveContact);
  assert.deepEqual(attempts, [captured.body, captured.body]);
  assert.equal(notifications.size, 1);
  assert.equal((await rowsFor(lead.leadId))[0].status, "accepted");
  await post("lead/cancel", lead);
});

test("contact delivery stops on a conflict, expiry and exhausted retries", async () => {
  const { token, lead } = await browserLead();
  await storeBrowserInput(token, input("+0000000000"), context);
  await runContactDelivery(endpoint, async () => new Response(null, { status: 409 }));
  assert.equal((await rowsFor(lead.leadId))[0].status, "failed");
  await storeBrowserInput(token, input("+0000000001"), context);
  const [, next] = await rowsFor(lead.leadId);
  let attempts = 0;
  const unavailable: typeof fetch = async () => { attempts++; return new Response(null, { status: 429 }); };
  for (let attempt = 0; attempt < 4; attempt++) {
    await runContactDelivery(endpoint, unavailable);
    await makeDue(next.id);
  }
  assert.equal(attempts, 3);
  assert.equal((await rowsFor(lead.leadId))[1].status, "failed");
  await storeBrowserInput(token, input("+0000000002"), context);
  await db.update(assistantLeadContacts).set({ expiresAt: new Date(0) }).where(eq(assistantLeadContacts.leadId, lead.leadId));
  await runContactDelivery(endpoint, unavailable);
  assert.equal(attempts, 3);
  await cleanupExpired();
  assert.equal((await rowsFor(lead.leadId)).length, 0);
});

test("contact webhook uses the dedicated URL and the existing site key", () => {
  const url = "https://example.invalid/webhook/contact";
  process.env.ASSISTANT_CONTACT_WEBHOOK_URL = url;
  process.env.ASSISTANT_N8N_WEBHOOK_KEY = "local-webhook-key";
  assert.deepEqual(contactWebhookConfiguration(), { target: new URL(url), secret: "local-webhook-key" });
  process.env.ASSISTANT_CONTACT_WEBHOOK_URL = "http://example.invalid/contact";
  assert.equal(contactWebhookConfiguration(), null);
  process.env.ASSISTANT_CONTACT_WEBHOOK_URL = url + "/?probe=1";
  process.env.ASSISTANT_MINIAPP_WEBHOOK_URL = url;
  assert.equal(contactWebhookConfiguration(), null);
});
