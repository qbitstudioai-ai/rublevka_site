import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNotNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { guestMessage, pageContext } from "./chat-contract";
import { legacyCard } from "./telegram-cards";
import { answerTimeout, dialogState, expirePending, invalidateDialogWork, limitRate, publish, recordGuest, retentionSeconds, withAssistantSettings,
  type Dialog, type Transaction } from "./chat-store";
import { assistantContactDeliveries as deliveries, assistantDialogs as dialogs, assistantLeadContacts as contacts,
  assistantMessages as messages, assistantTelegramUpdates as updates } from "./schema";
import { ApiError, canonicalJson } from "./security";
import { readSettings, telegramAvailable, telegramPresentation } from "./settings";
import { captureLeadPhone } from "./lead-contact";
import type { MiniAppDeliveryStatus } from "./miniapp-receipts";

const telegramId = z.string().regex(/^[1-9]\d{0,15}$/).refine((value) => Number(value) < 2 ** 52);
const identity = { userId: telegramId, chatId: telegramId, chatType: z.literal("private") };
const isPrivate = ({ userId, chatId }: { userId: string; chatId: string }) => userId === chatId;
const binding = { ...identity, dialogId: z.uuid() };
const updateId = z.string().regex(/^(0|[1-9]\d{0,15})$/).refine((value) => Number.isSafeInteger(Number(value)));
const greet = z.boolean().default(false);
const sessionInput = z.strictObject({ ...identity, greet }).refine(isPrivate);
const stateInput = z.strictObject(binding).refine(isPrivate);
const resetInput = z.strictObject({ ...binding, updateId, greet }).refine(isPrivate);
const messageInput = z.strictObject({ ...binding, updateId, text: guestMessage.shape.text,
  context: guestMessage.shape.context.default({ path: "/" }) }).refine(isPrivate);

function requireBinding(dialog: Dialog | undefined, id: string): asserts dialog is Dialog {
  if (!dialog || dialog.id !== id || dialog.expiresAt.getTime() <= Date.now()) throw new ApiError(404, "dialog_not_found");
}

async function boundDialog(tx: Transaction, chatId: string) {
  // Session creation and replacement must also serialize when no dialog row exists yet.
  await tx.execute(sql`select pg_advisory_xact_lock(${chatId}::bigint)`);
  const [dialog] = await tx.select().from(dialogs).where(eq(dialogs.telegramChatId, chatId)).for("update");
  return dialog;
}

async function createDialog(tx: Transaction, chatId: string, previous?: Dialog) {
  if (previous) {
    await invalidateDialogWork(tx, previous.id);
    await tx.update(dialogs).set({ closed: true, telegramChatId: null, version: previous.version + 1 })
      .where(eq(dialogs.id, previous.id));
  }
  const [dialog] = await tx.insert(dialogs).values({
    channel: "telegram", telegramChatId: chatId, sessionHash: randomBytes(32).toString("hex"),
    expiresAt: new Date(Date.now() + retentionSeconds() * 1000),
  }).returning();
  return dialog;
}

function fingerprint(input: object, key: string) {
  return createHmac("sha256", key).update(canonicalJson(input)).digest("hex");
}

async function claimUpdate(tx: Transaction, id: string, hash: string) {
  const [entry] = await tx.insert(updates).values({
    updateId: id, messageId: randomUUID(), fingerprint: hash, expiresAt: new Date(Date.now() + 6 * 86400_000),
  }).onConflictDoUpdate({ target: updates.updateId,
    set: { messageId: randomUUID(), dialogId: null, fingerprint: hash, miniAppAccepted: null, miniAppDelivery: null, miniAppDue: null,
      expiresAt: new Date(Date.now() + 6 * 86400_000) },
    setWhere: sql`${updates.expiresAt} <= now()` }).returning();
  if (entry) return { entry, duplicate: false };
  const [existing] = await tx.select().from(updates).where(eq(updates.updateId, id));
  if (!existing || existing.fingerprint !== hash) throw new ApiError(409, "id_conflict");
  return { entry: existing, duplicate: true };
}

export async function telegramGuest(operation: string, body: unknown, key: string) {
  if (operation === "settings") {
    z.strictObject({}).parse(body);
    await limitRate("telegram:settings", 120);
    return telegramPresentation(await readSettings());
  }
  if (operation === "session") {
    const input = sessionInput.parse(body);
    await limitRate("telegram:session", 120);
    return withAssistantSettings(async (tx, settings) => {
      if (!settings || !telegramAvailable(settings.telegramEnabled)) throw new ApiError(503, "channel_unavailable");
      const current = await boundDialog(tx, input.chatId);
      if (current && current.expiresAt.getTime() > Date.now()) return { dialogId: current.id, created: false, closed: current.closed };
      const dialog = await createDialog(tx, input.chatId, current);
      if (input.greet) await publish(tx, dialog, { id: randomUUID(), source: "assistant", requestId: null,
        text: (await telegramPresentation(settings)).greeting }, []);
      return { dialogId: dialog.id, created: true, closed: false };
    });
  }

  const command = operation === "reset" ? { kind: "reset" as const, input: resetInput.parse(body) }
    : operation === "message" ? { kind: "message" as const, input: messageInput.parse(body) }
      : { kind: "read" as const, input: stateInput.parse(body) };
  const { input } = command;
  const rateIdentity = fingerprint({ chatId: input.chatId }, key);
  await limitRate(`telegram:${operation}:${rateIdentity}`, operation === "reset" ? 4 : operation === "message" ? 12 : 40);
  return withAssistantSettings(async (tx, settings) => {
    if (!settings || !telegramAvailable(settings.telegramEnabled)) throw new ApiError(503, "channel_unavailable");
    const dialog = await boundDialog(tx, input.chatId);
    if (command.kind === "read") {
      requireBinding(dialog, input.dialogId);
      if (operation === "typing") {
        if (dialog.closed) throw new ApiError(409, "dialog_closed");
        return { allowed: true };
      }
      const state = await dialogState(tx, dialog);
      return {
        dialogId: state.dialogId, channel: state.channel, version: state.version, owner: state.owner, status: state.status,
        salesStage: state.salesStage, need: state.need, summary: state.summary, history: state.history, expiresAt: state.expiresAt,
      };
    }

    const mutation = command.input;
    const { entry, duplicate } = await claimUpdate(tx, mutation.updateId, fingerprint({ operation, ...mutation }, key));
    if (duplicate) {
      if (command.kind === "reset") {
        if (!entry.dialogId) throw new ApiError(404, "dialog_not_found");
        return { dialogId: entry.dialogId, created: false, status: "duplicate" };
      }
      if (!dialog || entry.dialogId !== dialog.id || dialog.closed || dialog.expiresAt.getTime() <= Date.now())
        return { status: "duplicate", id: entry.messageId, event: null };
      await expirePending(tx, dialog.id);
      const [row] = await tx.select({ event: messages.webhook }).from(messages)
        .where(and(eq(messages.dialogId, dialog.id), eq(messages.id, entry.messageId),
          eq(messages.version, dialog.version), or(eq(messages.status, "pending"), eq(messages.status, "complete")),
          gt(messages.createdAt, new Date(Date.now() - 120_000))));
      return { status: "duplicate", id: entry.messageId, event: row?.event ?? null };
    }
    requireBinding(dialog, input.dialogId);
    if (command.kind === "reset") {
      const next = await createDialog(tx, input.chatId, dialog);
      await tx.update(updates).set({ dialogId: next.id }).where(eq(updates.updateId, mutation.updateId));
      if (command.input.greet) await publish(tx, next, { id: randomUUID(), source: "assistant", requestId: null,
        text: (await telegramPresentation(settings)).greeting }, []);
      return { dialogId: next.id, created: true, status: "accepted" };
    }
    await expirePending(tx, dialog.id);
    const message = guestMessage.parse({ id: entry.messageId, text: command.input.text, context: command.input.context });
    const contact = await captureLeadPhone(tx, dialog, message.text);
    const event = contact ? null : await recordGuest(tx, dialog, message, () => pageContext(message.context));
    await tx.update(updates).set({ dialogId: dialog.id }).where(eq(updates.updateId, mutation.updateId));
    return { status: "accepted", id: entry.messageId, event };
  });
}

const normalizedUuid = z.uuid().transform((value) => value.toLowerCase());
export const miniAppMessage = guestMessage.extend({ id: normalizedUuid, dialogId: normalizedUuid.nullable() });

async function activeContactDelivery(tx: Transaction, dialog: Dialog, eventId?: string) {
  const [delivery] = await tx.select({ contact: deliveries.contact, status: deliveries.status }).from(contacts)
    .innerJoin(deliveries, and(eq(deliveries.leadId, contacts.leadId),
      sql`(${deliveries.contact} = ${contacts.status}
        OR (${contacts.status} = 'approved' AND ${deliveries.contact} = 'ready'))`))
    .where(and(eq(contacts.dialogId, dialog.id), eq(contacts.version, dialog.version), gt(contacts.expiresAt, new Date()),
      eventId ? eq(deliveries.id, eventId) : undefined))
    .orderBy(desc(deliveries.sequence)).limit(1);
  return delivery ?? null;
}

export async function miniAppTelegramHistory(userId: string, key: string) {
  await limitRate("miniapp:history:" + fingerprint({ userId }, key), 40);
  return withAssistantSettings(async (tx, settings) => {
    if (!settings || !telegramAvailable(settings.telegramEnabled)) throw new ApiError(503, "channel_unavailable");
    const dialog = await boundDialog(tx, userId);
    if (!dialog || dialog.expiresAt.getTime() <= Date.now()) {
      return { dialogId: null, closed: false, owner: "assistant", messages: [], contactDelivery: null };
    }
    await expirePending(tx, dialog.id);
    const rows = await tx.select({
      id: messages.id, source: messages.source, text: messages.text, cards: messages.cards, status: messages.status,
      delivery: sql<MiniAppDeliveryStatus | null>`${updates.miniAppDelivery}->>'status'`,
    }).from(messages).leftJoin(updates, and(eq(updates.dialogId, messages.dialogId), eq(updates.messageId, messages.id),
      isNotNull(updates.miniAppDelivery))).where(and(eq(messages.dialogId, dialog.id), ne(messages.status, "cancelled")))
      .orderBy(desc(messages.sequence)).limit(40);
    const contactDelivery = dialog.closed ? null : await activeContactDelivery(tx, dialog);
    return { dialogId: dialog.id, closed: dialog.closed, owner: dialog.owner,
      messages: rows.reverse().map((row) => ({ ...row, cards: row.cards.map(legacyCard) })),
      contactDelivery };
  });
}

export async function miniAppTelegramMessage(userId: string, input: z.infer<typeof miniAppMessage>, key: string) {
  await limitRate("telegram:message:" + fingerprint({ chatId: userId }, key), 12);
  return withAssistantSettings(async (tx, settings) => {
    if (!settings || !telegramAvailable(settings.telegramEnabled)) throw new ApiError(503, "channel_unavailable");
    const current = await boundDialog(tx, userId);
    const active = current && current.expiresAt.getTime() > Date.now() ? current : undefined;
    const update = "miniapp:" + fingerprint({ userId }, key) + ":" + input.id;
    const { entry, duplicate } = await claimUpdate(tx, update, fingerprint(input, key));
    if (duplicate) {
      const delivery = active && !active.closed && entry.dialogId === active.id
        ? await activeContactDelivery(tx, active, entry.messageId) : null;
      return { id: entry.messageId,
        status: delivery?.status ?? entry.miniAppDelivery?.status ?? (entry.miniAppAccepted ? "accepted" : "unconfirmed"),
        ...(delivery && { contact: delivery.contact }) };
    }
    if ((active?.id ?? null) !== input.dialogId) throw new ApiError(409, "dialog_changed");
    const dialog = active ?? await createDialog(tx, userId, current);
    await expirePending(tx, dialog.id);
    const contact = await captureLeadPhone(tx, dialog, input.text, entry.messageId);
    if (contact) {
      // The separate contact receipt is erased with the lead. Keep a duplicate marker without contact data.
      await tx.update(updates).set({ dialogId: dialog.id, miniAppDelivery: { status: "cancelled" } }).where(eq(updates.updateId, update));
      return { id: entry.messageId, status: "queued" as const, contact };
    }
    const event = await recordGuest(tx, dialog, { ...input, id: entry.messageId }, () => pageContext(input.context), false);
    const body = JSON.stringify({
      protocol: "1", channel: "telegram", ingress: "miniapp", dialogId: dialog.id, id: entry.messageId,
      version: dialog.version, event,
    });
    const now = Date.now();
    const status = "queued" as const;
    const deadline = Math.min(Date.parse(event.time) + answerTimeout, dialog.expiresAt.getTime());
    await tx.update(updates).set({
      dialogId: dialog.id, miniAppDue: new Date(now),
      miniAppDelivery: { status, version: dialog.version, owner: dialog.owner, body, deadline, attempts: 0,
        uncertain: false },
    }).where(eq(updates.updateId, update));
    return { id: entry.messageId, status };
  });
}
