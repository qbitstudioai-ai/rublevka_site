import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { prune, withAssistantSettings } from "./chat-store";
import { assistantDialogs as dialogs, assistantMessages as messages, type TelegramCardAction } from "./schema";
import { ApiError } from "./security";
import { telegramAvailable } from "./settings";
import { plainTelegramText, withTelegramCard } from "./telegram-cards";

const maxAttempts = 5;
const leaseMs = 30_000;
type Message = typeof messages.$inferSelect;
const leaseInput = {
  dialogId: z.uuid(), messageId: z.uuid(), lease: z.uuid(),
};
const startInput = z.strictObject(leaseInput);
const ackInput = z.strictObject({
  ...leaseInput,
  result: z.enum(["sent", "retry", "failed", "photo_rejected"]),
  retryAfter: z.number().int().min(1).max(86400).optional(),
}).refine((value) => value.retryAfter === undefined || value.result === "retry");

function queued() {
  return and(ne(messages.source, "guest"), eq(messages.status, "complete"),
    isNull(messages.deliveredAt), eq(messages.telegramFailed, false));
}

function partCount(row: Message) { return Number(Boolean(row.text)) + row.cards.length; }

function deliveryPart(row: Message): { text: string; url?: string; photo?: string; titleLength?: number; actions?: TelegramCardAction[] } {
  if (row.text && row.telegramPart === 0) {
    return { text: row.source === "assistant" ? plainTelegramText(row.text).slice(0, 3500).toWellFormed() : row.text };
  }
  const card = row.cards[row.telegramPart - Number(Boolean(row.text))];
  const { title, url, photo } = card;
  const telegram = card.telegram ?? withTelegramCard(card).telegram;
  return { text: title, ...telegram, url, ...(!row.telegramTextFallback && photo ? { photo } : {}) };
}

export async function telegramDelivery(operation: "claim" | "start" | "ack", body: unknown) {
  const command = operation === "ack" ? { kind: "ack" as const, input: ackInput.parse(body) }
    : operation === "start" ? { kind: "start" as const, input: startInput.parse(body) }
      : { kind: "claim" as const, input: z.strictObject({}).parse(body) };
  return withAssistantSettings(async (tx, settings) => {
    if (!telegramAvailable(settings?.telegramEnabled ?? false)) throw new ApiError(503, "channel_unavailable");
    const now = new Date();
    const active = and(eq(dialogs.channel, "telegram"), eq(dialogs.closed, false),
      isNotNull(dialogs.telegramChatId), gt(dialogs.expiresAt, now));
    if (command.kind !== "claim") {
      const { input } = command;
      const [dialog] = await tx.select({ id: dialogs.id, version: dialogs.version, chatId: dialogs.telegramChatId }).from(dialogs)
        .where(and(active, eq(dialogs.id, input.dialogId))).for("update");
      if (!dialog?.chatId) throw new ApiError(404, "dialog_not_found");
      const [row] = await tx.select().from(messages).where(and(eq(messages.dialogId, dialog.id), eq(messages.id, input.messageId)));
      if (!row || row.status !== "complete" || row.source === "guest" || row.version !== dialog.version)
        throw new ApiError(409, "stale_delivery");
      if (command.kind === "ack" && row.telegramAck === input.lease) return { status: "duplicate" };
      if (row.telegramLease !== input.lease) throw new ApiError(409, "stale_delivery");
      if (row.deliveredAt || row.telegramFailed || !row.telegramAttempts) throw new ApiError(409, "stale_delivery");
      if (command.kind === "start") {
        if (row.telegramStarted || !row.telegramAvailableAt || row.telegramAvailableAt <= now)
          throw new ApiError(409, "stale_delivery");
        const lease = randomUUID();
        await tx.update(messages).set({
          telegramLease: lease, telegramStarted: true, telegramAvailableAt: new Date(now.getTime() + leaseMs),
        }).where(eq(messages.sequence, row.sequence));
        return { job: { dialogId: dialog.id, messageId: row.id, lease, chatId: dialog.chatId, part: deliveryPart(row) } };
      }
      if (row.telegramStarted) {
        const { result, retryAfter: requestedDelay } = command.input;
        const terminal = result === "failed" || (result === "retry" && row.telegramAttempts >= maxAttempts);
        const completed = result === "sent" && row.telegramPart + 1 >= partCount(row);
        if (result === "photo_rejected" && !deliveryPart(row).photo) throw new ApiError(409, "stale_delivery");
        const retryAfter = result === "retry" && !terminal ? Math.max(requestedDelay ?? 0, 2 ** row.telegramAttempts) : 0;
        await tx.update(messages).set({
          deliveredAt: completed ? now : null,
          telegramFailed: terminal,
          telegramPart: row.telegramPart + Number(result === "sent"),
          telegramAttempts: result === "retry" ? row.telegramAttempts : 0,
          telegramAvailableAt: retryAfter ? new Date(now.getTime() + retryAfter * 1000) : now,
          telegramTextFallback: result === "photo_rejected" || (result === "retry" && row.telegramTextFallback),
          telegramLease: null,
          telegramStarted: false,
          telegramAck: input.lease,
        }).where(eq(messages.sequence, row.sequence));
        if (completed || terminal) await prune(tx, dialog.id);
        return { status: "accepted" };
      }
      throw new ApiError(409, "stale_delivery");
    }

    // Choose only the head of each dialogue. A retry or a lease holds back later replies in that chat.
    const heads = tx.selectDistinctOn([messages.dialogId], {
      dialogId: messages.dialogId, sequence: messages.sequence, availableAt: messages.telegramAvailableAt,
    }).from(messages).innerJoin(dialogs, eq(dialogs.id, messages.dialogId))
      .where(and(queued(), active, eq(messages.version, dialogs.version)))
      .orderBy(asc(messages.dialogId), asc(messages.sequence)).as("heads");
    const [candidate] = await tx.select().from(heads)
      .where(or(isNull(heads.availableAt), lte(heads.availableAt, now))).orderBy(asc(heads.sequence)).limit(1);
    if (!candidate) return { job: null };
    const [dialog] = await tx.select().from(dialogs).where(and(active, eq(dialogs.id, candidate.dialogId)))
      .for("update", { skipLocked: true });
    if (!dialog?.telegramChatId) return { job: null };
    const [row] = await tx.select().from(messages).where(and(queued(), eq(messages.sequence, candidate.sequence),
      eq(messages.version, dialog.version), or(isNull(messages.telegramAvailableAt), lte(messages.telegramAvailableAt, now))));
    if (!row) return { job: null };
    if (row.telegramAttempts >= maxAttempts) {
      await tx.update(messages).set({ telegramFailed: true }).where(eq(messages.sequence, row.sequence));
      await prune(tx, dialog.id);
      return { job: null };
    }
    const lease = randomUUID();
    await tx.update(messages).set({ telegramLease: lease, telegramStarted: false, telegramAvailableAt: new Date(now.getTime() + leaseMs),
      telegramAttempts: sql`${messages.telegramAttempts} + 1` }).where(eq(messages.sequence, row.sequence));
    return { job: { dialogId: dialog.id, messageId: row.id, lease } };
  });
}
