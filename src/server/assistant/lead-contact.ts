import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, gte, lte, ne } from "drizzle-orm";
import { z } from "zod";
import type { Dialog, Transaction } from "./chat-store";
import { normalizePhone } from "./phone";
import { assistantContactDeliveries as deliveries, assistantLeadContacts as contacts, assistantMessages as messages } from "./schema";
import { ApiError, redact } from "./security";

export function leadConfiguration() {
  const deliveryKey = process.env.ASSISTANT_LEAD_DELIVERY_KEY;
  const phoneKey = process.env.ASSISTANT_LEAD_PHONE_KEY;
  const minutes = Number(process.env.ASSISTANT_LEAD_RETENTION_MINUTES);
  const otherKeys = [process.env.ASSISTANT_OPERATOR_KEY, process.env.ASSISTANT_N8N_CALLBACK_KEY,
    process.env.ASSISTANT_N8N_WEBHOOK_KEY, process.env.ASSISTANT_KNOWLEDGE_KEY, process.env.ASSISTANT_EVENTS_KEY,
    process.env.ASSISTANT_TELEGRAM_CLIENT_KEY, process.env.ASSISTANT_TELEGRAM_DELIVERY_KEY];
  if (!deliveryKey || !/^[A-Za-z0-9_-]{43,128}$/.test(deliveryKey) || !phoneKey || !/^[0-9a-f]{64}$/.test(phoneKey) ||
      phoneKey === deliveryKey || otherKeys.includes(deliveryKey) || otherKeys.includes(phoneKey) ||
      !Number.isInteger(minutes) || minutes < 5 || minutes > 60) return null;
  return { deliveryKey, phoneKey: Buffer.from(phoneKey, "hex"), minutes };
}

const normalizedId = z.uuid().transform((value) => value.toLowerCase());
const binding = { dialogId: normalizedId, version: z.number().int().min(1).max(2147483647), leadId: normalizedId };
const leadLookup = z.strictObject(binding);
const begin = z.strictObject({ ...binding, noticeMessageId: normalizedId });
const approval = z.strictObject({ ...binding, notificationId: normalizedId });
const contact = approval.extend({ text: z.string().trim().min(1).max(3500) });
const approve = approval.extend({ replaceNotificationId: normalizedId.optional() });
const feedback = leadLookup.extend({
  id: normalizedId, text: z.string().trim().min(1).max(3500),
  expectedStatus: z.enum(["invalid", "ready", "approved", "cancelled"]),
});
export const leadOperations = { begin, status: leadLookup, cancel: leadLookup, approve, feedback, contact };
export type LeadOperation = keyof typeof leadOperations;
export type LeadInput = z.infer<(typeof leadOperations)[LeadOperation]>;
type Contact = typeof contacts.$inferSelect;
type Configuration = NonNullable<ReturnType<typeof leadConfiguration>>;

function aad(row: Pick<Contact, "dialogId" | "leadId" | "version">) {
  return Buffer.from(`${row.dialogId}:${row.leadId}:${row.version}`);
}

function seal(row: Contact, phone: string, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(aad(row));
  const ciphertext = Buffer.concat([cipher.update(phone, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function unseal(row: Contact, ciphertext: string, key: Buffer) {
  const data = Buffer.from(ciphertext, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12))
    .setAAD(aad(row)).setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

function presentation(row: Contact) {
  return { status: row.status, expiresAt: row.expiresAt.toISOString() };
}

export async function changeLead(
  tx: Transaction, dialog: Dialog, operation: LeadOperation, input: LeadInput, config: Configuration,
) {
  if (dialog.closed || dialog.version !== input.version) throw new ApiError(409, "stale_state");
  const now = new Date();
  await tx.delete(contacts).where(and(eq(contacts.dialogId, dialog.id), lte(contacts.expiresAt, now)));
  const where = and(eq(contacts.leadId, input.leadId), eq(contacts.dialogId, dialog.id), eq(contacts.version, dialog.version));
  const [row] = await tx.select().from(contacts).where(where);
  if ("noticeMessageId" in input) {
    if (row) {
      if (row.noticeMessageId !== input.noticeMessageId) throw new ApiError(409, "id_conflict");
      return presentation(row);
    }
    const [existing] = await tx.select({ id: contacts.leadId }).from(contacts)
      .where(and(eq(contacts.dialogId, dialog.id), ne(contacts.status, "cancelled")));
    if (existing) throw new ApiError(409, "lead_pending");
    const expiresAt = new Date(Math.min(dialog.expiresAt.getTime(), now.getTime() + config.minutes * 60_000));
    const [created] = await tx.insert(contacts).values({ ...input, dialogId: dialog.id, requestedAt: now, expiresAt })
      .onConflictDoNothing().returning();
    if (!created) throw new ApiError(409, "id_conflict");
    return presentation(created);
  }
  if (!row) throw new ApiError(404, "lead_not_found");
  if (operation === "status") return presentation(row);
  if ("expectedStatus" in input) {
    if (row.status !== input.expectedStatus) throw new ApiError(409, "lead_status_changed");
    return presentation(row);
  }
  if (operation === "cancel") {
    const [cancelled] = await tx.update(contacts).set({ status: "cancelled", phoneCiphertext: null, notificationId: null })
      .where(where).returning();
    await tx.delete(deliveries).where(eq(deliveries.leadId, row.leadId));
    return presentation(cancelled);
  }
  if (!("notificationId" in input) || !row.phoneCiphertext) throw new ApiError(409, "contact_required");
  if (operation === "approve") {
    if (row.status === "approved" && row.notificationId === input.notificationId) return presentation(row);
    const replace = "replaceNotificationId" in input ? input.replaceNotificationId : undefined;
    if ((row.status === "ready" && !replace) || (row.status === "approved" && replace === row.notificationId)) {
      const [approved] = await tx.update(contacts).set({ status: "approved", notificationId: input.notificationId }).where(where).returning();
      return presentation(approved);
    }
  }
  if (row.status !== "approved" || row.notificationId !== input.notificationId) throw new ApiError(409, "lead_not_approved");
  if ("text" in input) {
    return { phone: unseal(row, row.phoneCiphertext, config.phoneKey), text: redact(input.text) };
  }
  return presentation(row);
}

export async function captureLeadPhone(tx: Transaction, dialog: Dialog, text: string, eventId: string = randomUUID()) {
  const config = leadConfiguration();
  if (!config || dialog.closed || !/^\+?[\d\s().-]{7,40}$/.test(text) ||
      !/\d(?:\D*\d){6}/.test(text) || /^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [row] = await tx.select().from(contacts).where(and(eq(contacts.dialogId, dialog.id),
    eq(contacts.version, dialog.version), gt(contacts.expiresAt, new Date()), ne(contacts.status, "cancelled")));
  if (!row || (row.status !== "waiting" && row.status !== "invalid")) return null;
  const [notice] = await tx.select({ id: messages.id }).from(messages).where(and(eq(messages.dialogId, dialog.id),
    eq(messages.id, row.noticeMessageId), eq(messages.version, dialog.version), ne(messages.source, "guest"), eq(messages.status, "complete"),
    gte(messages.createdAt, row.requestedAt), gt(messages.deliveredAt, row.requestedAt)));
  if (!row.noticePublished || !notice) throw new ApiError(409, "contact_notice_pending");
  const phone = normalizePhone(text);
  const status: "ready" | "invalid" = phone ? "ready" : "invalid";
  const now = new Date();
  const [accepted] = await tx.update(contacts).set({ status, phoneCiphertext: phone ? seal(row, phone, config.phoneKey) : null })
    .where(and(eq(contacts.leadId, row.leadId), gt(contacts.expiresAt, now))).returning({ id: contacts.leadId });
  if (!accepted) return null;
  const body = JSON.stringify({
    protocol: "1", ingress: "contact", channel: dialog.channel, dialogId: dialog.id, id: eventId,
    version: dialog.version, leadId: row.leadId, contact: status,
  });
  await tx.insert(deliveries).values({ id: eventId, leadId: row.leadId, body, contact: status, dueAt: now });
  return status;
}

export async function publishLeadNotice(tx: Transaction, dialog: Dialog, leadId: string, noticeId: string) {
  const [row] = await tx.update(contacts).set({ noticePublished: true }).where(and(
    eq(contacts.dialogId, dialog.id), eq(contacts.version, dialog.version), eq(contacts.leadId, leadId),
    eq(contacts.noticeMessageId, noticeId), eq(contacts.status, "waiting"), gt(contacts.expiresAt, new Date()),
  )).returning({ id: contacts.leadId });
  if (!row) throw new ApiError(409, "lead_notice_conflict");
}
