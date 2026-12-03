import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "../events/db";
import { acceptGuest, acknowledge, cleanupExpired, operate, readDialog, readMessages, receive, session, storeBrowserInput } from "./chat-store";
import { assistantRequest } from "./http";
import { assistantLeadContacts, assistantTelegramUpdates } from "./schema";
import { saveSettings } from "./settings";
import { miniAppTelegramHistory, miniAppTelegramMessage } from "./telegram-store";
import { runMiniAppDelivery } from "./miniapp-delivery";

const operator = "a".repeat(64), delivery = "b".repeat(64), client = "c".repeat(64);
const context = { route: "/", type: "home", id: null, stay: null };
const input = (text: string) => ({ id: randomUUID(), text, context: { path: "/" } });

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
  assert.deepEqual(await storeBrowserInput(token, input("+0000000000"), context), { contact: "invalid" });
  assert.equal((await post("lead/status", lead)).data.status, "invalid");
  const feedback = { ...lead, id: randomUUID(), expectedStatus: "invalid", text: "Уточните телефон +44 20 7946 0958" };
  assert.equal((await post("lead/feedback", feedback)).data.status, "accepted");
  assert.equal((await post("lead/feedback", feedback)).data.status, "duplicate");
  assert.equal((await readMessages(token)).messages.find(({ id }) => id === feedback.id)?.text, "Уточните телефон [скрыто]");
  assert.equal(await acceptGuest(token, input("+1 202 555 0100"), context), null);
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
  const attempt = message("7800002", "8 (800) 555-35-35");
  const accepted = await post("telegram/message", attempt, client);
  assert.equal(accepted.data.event, null);
  assert.equal(accepted.data.contact, "ready");
  assert.equal((await post("telegram/message", attempt, client)).data.event, null);
  const notificationId = randomUUID();
  const outbound = { ...lead, notificationId, text: "Заявка гостя" };
  await post("lead/approve", { ...lead, notificationId });
  assert.deepEqual((await post("lead/contact", outbound, delivery)).data, { phone: "+78005553535", text: "Заявка гостя" });
  await operate({ dialogId, id: randomUUID(), version: 1, action: "takeover" });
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
  const contact = await miniAppTelegramMessage(identity.userId, number, client);
  assert.equal(contact.contact, "ready");
  assert.deepEqual(await miniAppTelegramMessage(identity.userId, number, client), contact);
  const [receipt] = await db.select().from(assistantTelegramUpdates).where(eq(assistantTelegramUpdates.messageId, contact.id));
  assert.ok(receipt.miniAppDelivery && "body" in receipt.miniAppDelivery);
  assert.equal(JSON.parse(receipt.miniAppDelivery.body).event, null);
  assert.equal(JSON.parse(receipt.miniAppDelivery.body).leadId, lead.leadId);
  assert.ok(!receipt.miniAppDelivery.body.includes("555-35-35"));
  const serialized = JSON.stringify(await miniAppTelegramHistory(identity.userId, client));
  assert.ok(!serialized.includes("555-35-35"));
  assert.equal((await post("lead/status", lead)).data.status, "ready");
  assert.equal((await post("lead/cancel", lead)).status, 200);
  assert.equal((await post("lead/begin", { ...lead, leadId: randomUUID(), noticeMessageId: randomUUID() })).status, 200);
  let delivered = 0;
  await runMiniAppDelivery({ target: new URL("https://example.invalid/fixture"), secret: "isolated-test-key" }, async () => {
    delivered++;
    return new Response(null, { status: 202 });
  });
  assert.equal(delivered, 0);
  assert.equal((await miniAppTelegramMessage(identity.userId, number, client)).status, "cancelled");
  assert.equal((await miniAppTelegramHistory(identity.userId, client)).contactDelivery, null);
});
