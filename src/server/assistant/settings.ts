import { and, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../events/db";
import { administrator } from "./knowledge";
import { assistantConsultations, assistantDialogs, assistantLeadContacts, assistantMessages, assistantSettings, assistantSettingsAudit, assistantTelegramUpdates } from "./schema";
import { clearMiniAppDeliveries } from "./miniapp-receipts";
import { receiptKey } from "./receipt-fingerprint";

export const settingsInput = z.strictObject({
  enabled: z.boolean(),
  greeting: z.string().trim().max(1800).transform((value) => value || null),
  unavailable: z.string().trim().min(1).max(300),
  phone: z.string().trim().max(24).regex(/^(?:\+?\d[\d ()-]{8,22}\d)?$/).transform((value) => value || null),
  telegramEnabled: z.boolean().optional(),
  telegramGreeting: z.string().trim().max(1800).transform((value) => value || null).optional(),
  telegramUnavailable: z.string().trim().max(300).transform((value) => value || null).optional(),
});
const defaults: Omit<typeof assistantSettings.$inferSelect, "id"> = { enabled: false, greeting: null, unavailable: "Ассистент пока недоступен.", phone: null,
  telegramEnabled: false, telegramGreeting: null, telegramUnavailable: null };

export function telegramConfiguration() {
  const client = process.env.ASSISTANT_TELEGRAM_CLIENT_KEY;
  const delivery = process.env.ASSISTANT_TELEGRAM_DELIVERY_KEY;
  if (!client || !delivery || client.length < 32 || delivery.length < 32 || client === delivery ||
      [process.env.ASSISTANT_OPERATOR_KEY, process.env.ASSISTANT_N8N_CALLBACK_KEY, process.env.ASSISTANT_KNOWLEDGE_KEY]
        .some((key) => key === client || key === delivery)) return null;
  return { client, delivery };
}

export function telegramAvailable(enabled: boolean) {
  return enabled && process.env.ASSISTANT_TELEGRAM_ENABLED === "true" && Boolean(telegramConfiguration()) &&
    Boolean(process.env.ASSISTANT_N8N_CALLBACK_KEY && process.env.ASSISTANT_OPERATOR_KEY && receiptKey());
}

export async function readSettings() {
  if (!process.env.DATABASE_URL) return defaults;
  const [row] = await db.select().from(assistantSettings).where(eq(assistantSettings.id, 1));
  return row ?? defaults;
}

export async function saveSettings(actorId: string, input: z.input<typeof settingsInput>) {
  const changes = settingsInput.parse(input);
  await db.transaction(async (tx) => {
    await tx.insert(assistantSettings).values({ id: 1, ...changes })
      .onConflictDoUpdate({ target: assistantSettings.id, set: changes });
    const disabled = [
      ...(!changes.enabled ? ["web" as const] : []),
      ...(changes.telegramEnabled === false ? ["telegram" as const] : []),
    ];
    if (disabled.length) {
      const filter = and(inArray(assistantDialogs.channel, disabled), eq(assistantDialogs.closed, false),
        gt(assistantDialogs.expiresAt, new Date()));
      const active = tx.select({ id: assistantDialogs.id }).from(assistantDialogs)
        .where(filter);
      await tx.delete(assistantLeadContacts).where(inArray(assistantLeadContacts.dialogId, active));
      await tx.update(assistantDialogs).set({ version: sql`${assistantDialogs.version} + 1` })
        .where(filter);
      if (changes.telegramEnabled === false)
        await clearMiniAppDeliveries(tx, inArray(assistantTelegramUpdates.dialogId, active));
      await tx.update(assistantConsultations).set({ status: "cancelled", result: null })
        .where(and(inArray(assistantConsultations.dialogId, active), inArray(assistantConsultations.status, ["requested", "answered"])));
      await tx.update(assistantMessages).set({ status: "cancelled" })
        .where(and(inArray(assistantMessages.dialogId, active), ne(assistantMessages.source, "guest"), isNull(assistantMessages.deliveredAt)));
      await tx.update(assistantMessages).set({ status: "complete", webhook: null, dispatchLease: null })
        .where(and(inArray(assistantMessages.dialogId, active), eq(assistantMessages.source, "guest"),
          or(inArray(assistantMessages.status, ["pending", "sending"]), sql`${assistantMessages.webhook} is not null`)));
    }
    await tx.insert(assistantSettingsAudit).values({ actorId, changes });
  });
}

export async function publicSettings() {
  const settings = await readSettings();
  const contact = settings.phone ? { title: settings.phone, url: "tel:" + settings.phone.replace(/[^+\d]/g, "") }
    : await administrator();
  return { enabled: settings.enabled && process.env.ASSISTANT_CHAT_ENABLED === "true", greeting: settings.greeting, unavailable: settings.unavailable, contact };
}

export async function telegramPresentation(settings = defaults) {
  const contact = settings.phone ? { title: settings.phone, url: "tel:" + settings.phone.replace(/[^+\d]/g, "") }
    : await administrator();
  return {
    available: telegramAvailable(settings.telegramEnabled),
    greeting: settings.telegramGreeting ?? settings.greeting ?? "Добро пожаловать в волшебный мир «Рублевки»!",
    unavailable: settings.telegramUnavailable ?? settings.unavailable,
    contact,
  };
}
