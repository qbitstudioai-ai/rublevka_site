import { sql } from "drizzle-orm";
import { bigint, bigserial, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { MiniAppDeliveryState } from "./miniapp-receipts";

export const assistantDialogs = pgTable("assistant_dialogs", {
  id: uuid().primaryKey().defaultRandom(),
  sessionHash: text("session_hash").notNull().unique(),
  channel: text().$type<"web" | "telegram">().notNull().default("web"),
  telegramChatId: text("telegram_chat_id"),
  owner: text().$type<"assistant" | "staff">().notNull().default("assistant"),
  version: integer().notNull().default(1),
  closed: boolean().notNull().default(false),
  telegramTopic: text("telegram_topic"),
  salesStage: text("sales_stage"),
  need: jsonb().$type<Record<string, unknown>>(),
  summary: text(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("assistant_dialogs_expiry").on(table.expiresAt),
  uniqueIndex("assistant_dialogs_topic").on(table.telegramTopic),
  uniqueIndex("assistant_dialogs_telegram_chat").on(table.telegramChatId),
  check("assistant_dialogs_channel", sql`(${table.channel} = 'web' AND ${table.telegramChatId} IS NULL)
    OR (${table.channel} = 'telegram' AND (${table.telegramChatId} IS NOT NULL OR ${table.closed}))`),
]);

export type Card = { title: string; url: string; photo?: string };
export type TelegramCardAction = { kind: "details" | "dates" | "map" | "event" | "events"; path: string };
export type StoredCard = Card & { telegram?: { text: string; titleLength: number; actions: TelegramCardAction[] } };
export const assistantMessages = pgTable("assistant_messages", {
  sequence: bigserial({ mode: "number" }).primaryKey(),
  dialogId: uuid("dialog_id").notNull().references(() => assistantDialogs.id, { onDelete: "cascade" }),
  id: uuid().notNull(),
  source: text().$type<"guest" | "assistant" | "staff">().notNull(),
  requestId: uuid("request_id"),
  text: text().notNull(),
  cards: jsonb().$type<StoredCard[]>().notNull().default([]),
  version: integer().notNull(),
  status: text().$type<"sending" | "pending" | "complete" | "failed" | "cancelled">().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  webhook: jsonb().$type<Record<string, unknown>>(),
  dispatchLease: timestamp("dispatch_lease", { withTimezone: true }),
  dispatchAttempts: integer("dispatch_attempts").notNull().default(0),
  telegramPart: integer("telegram_part").notNull().default(0),
  telegramAttempts: integer("telegram_attempts").notNull().default(0),
  telegramLease: uuid("telegram_lease"),
  telegramStarted: boolean("telegram_started").notNull().default(false),
  telegramAck: uuid("telegram_ack"),
  telegramAvailableAt: timestamp("telegram_available_at", { withTimezone: true }),
  telegramFailed: boolean("telegram_failed").notNull().default(false),
  telegramTextFallback: boolean("telegram_text_fallback").notNull().default(false),
}, (table) => [
  index("assistant_messages_dialog_order").on(table.dialogId, table.sequence),
  index("assistant_messages_delivery").on(table.dialogId, table.sequence).where(sql`
    ${table.source} <> 'guest' AND ${table.status} = 'complete' AND ${table.deliveredAt} IS NULL AND NOT ${table.telegramFailed}`),
]);

export const assistantTelegramUpdates = pgTable("assistant_telegram_updates", {
  updateId: text("update_id").primaryKey(),
  dialogId: uuid("dialog_id").references(() => assistantDialogs.id, { onDelete: "set null" }),
  messageId: uuid("message_id").notNull(),
  fingerprint: text().notNull(),
  miniAppAccepted: boolean("miniapp_accepted"),
  miniAppDue: timestamp("miniapp_due", { withTimezone: true }),
  miniAppDelivery: jsonb("miniapp_delivery").$type<MiniAppDeliveryState>(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("assistant_telegram_updates_expiry").on(table.expiresAt),
  index("assistant_miniapp_delivery_due").on(table.miniAppDue).where(sql`${table.miniAppDue} is not null`),
  index("assistant_miniapp_receipt").on(table.dialogId, table.messageId).where(sql`${table.miniAppDelivery} is not null`),
]);

export const assistantMiniAppSessions = pgTable("assistant_miniapp_sessions", {
  proof: text().primaryKey(),
  tokenHash: text("token_hash").unique(),
  telegramUserId: text("telegram_user_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("assistant_miniapp_sessions_expiry").on(table.expiresAt)]);

export const assistantLeadContacts = pgTable("assistant_lead_contacts", {
  leadId: uuid("lead_id").primaryKey(),
  dialogId: uuid("dialog_id").notNull().references(() => assistantDialogs.id, { onDelete: "cascade" }),
  version: integer().notNull(),
  noticeMessageId: uuid("notice_message_id").notNull(),
  noticePublished: boolean("notice_published").notNull().default(false),
  status: text().$type<"waiting" | "invalid" | "ready" | "approved" | "cancelled">().notNull().default("waiting"),
  phoneCiphertext: text("phone_ciphertext"),
  notificationId: uuid("notification_id"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("assistant_lead_contacts_expiry").on(table.expiresAt),
  index("assistant_lead_contacts_dialog").on(table.dialogId),
  uniqueIndex("assistant_lead_contacts_current").on(table.dialogId).where(sql`${table.status} <> 'cancelled'`),
]);

export type ContactDeliveryStatus = "queued" | "sending" | "retrying" | "uncertain" |
  "accepted" | "failed" | "unconfirmed" | "cancelled";

export const assistantContactDeliveries = pgTable("assistant_contact_deliveries", {
  sequence: bigserial({ mode: "number" }).primaryKey(),
  id: uuid().notNull().unique(),
  leadId: uuid("lead_id").notNull().references(() => assistantLeadContacts.leadId, { onDelete: "cascade" }),
  contact: text().$type<"ready" | "invalid">().notNull(),
  body: text(),
  status: text().$type<ContactDeliveryStatus>().notNull().default("queued"),
  attempts: integer().notNull().default(0),
  uncertain: boolean().notNull().default(false),
  dueAt: timestamp("due_at", { withTimezone: true }),
}, (table) => [
  index("assistant_contact_deliveries_lead_order").on(table.leadId, table.sequence),
  index("assistant_contact_deliveries_due").on(table.dueAt).where(sql`${table.dueAt} is not null`),
]);

export const assistantReceipts = pgTable("assistant_receipts", {
  dialogId: uuid("dialog_id").notNull().references(() => assistantDialogs.id, { onDelete: "cascade" }),
  id: uuid().notNull(),
  kind: text().notNull(),
  fingerprint: text(),
}, (table) => [primaryKey({ columns: [table.dialogId, table.id] })]);

export const assistantRates = pgTable("assistant_rates", {
  key: text().primaryKey(),
  bucket: bigint({ mode: "number" }).notNull(),
  count: integer().notNull(),
}, (table) => [index("assistant_rates_bucket").on(table.bucket)]);

export const assistantSettings = pgTable("assistant_settings", {
  id: integer().primaryKey(),
  enabled: boolean().notNull(),
  greeting: text(),
  unavailable: text().notNull(),
  phone: text(),
  telegramEnabled: boolean("telegram_enabled").notNull().default(false),
  telegramGreeting: text("telegram_greeting"),
  telegramUnavailable: text("telegram_unavailable"),
});
export const assistantSettingsAudit = pgTable("assistant_settings_audit", {
  id: bigserial({ mode: "number" }).primaryKey(),
  actorId: uuid("actor_id").notNull(),
  changes: jsonb().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const assistantConsultations = pgTable("assistant_consultations", {
  id: uuid().primaryKey(),
  dialogId: uuid("dialog_id").notNull().references(() => assistantDialogs.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").notNull(),
  version: integer().notNull(),
  question: text().notNull(),
  result: text(),
  status: text().$type<"requested" | "answered" | "delivered" | "cancelled">().notNull().default("requested"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("assistant_consultations_dialog").on(table.dialogId, table.createdAt)]);
