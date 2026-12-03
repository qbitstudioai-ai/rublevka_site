import { and, eq, isNotNull, or, sql } from "drizzle-orm";
import { db } from "../events/db";
import type { Transaction } from "./chat-store";
import { assistantTelegramUpdates as updates } from "./schema";

type Contact = "ready" | "invalid";
type Active = {
  status: "queued" | "sending" | "retrying" | "uncertain";
  version: number;
  owner: "assistant" | "staff";
  deadline: number;
  body: string;
  attempts: number;
  uncertain: boolean;
  contact?: Contact;
  leadId?: string;
};
type Terminal = { status: "accepted" | "failed" | "unconfirmed" | "cancelled"; contact?: Contact; leadId?: string; version?: number };
export type MiniAppDeliveryState = Active | Terminal;
export type MiniAppDeliveryStatus = MiniAppDeliveryState["status"];

export function finishMiniApp(state: MiniAppDeliveryState, status: Terminal["status"]) {
  const miniAppDelivery: Terminal = {
    status, ...(status !== "cancelled" && state.contact && {
      contact: state.contact, leadId: state.leadId, version: state.version,
    }),
  };
  return { miniAppDue: null, miniAppDelivery, miniAppAccepted: status === "accepted" ? true : null };
}

export function clearMiniAppDeliveries(tx: Transaction, filter: ReturnType<typeof and>) {
  return tx.update(updates).set({
    miniAppDue: null,
    miniAppDelivery: { status: "cancelled" },
  }).where(and(isNotNull(updates.miniAppDue), filter));
}

export function expireMiniAppDeliveries() {
  const now = new Date();
  return db.update(updates).set({
    miniAppDue: null,
    miniAppDelivery: sql`jsonb_strip_nulls(jsonb_build_object(
      'status', CASE
        WHEN ${updates.dialogId} IS NULL THEN 'cancelled'
        WHEN ${updates.miniAppDelivery}->>'uncertain' = 'true' OR ${updates.miniAppDelivery}->>'status' = 'sending' THEN 'unconfirmed'
        ELSE 'failed'
      END, 'contact', ${updates.miniAppDelivery}->>'contact', 'leadId', ${updates.miniAppDelivery}->>'leadId',
      'version', ${updates.miniAppDelivery}->'version'))`,
  }).where(and(isNotNull(updates.miniAppDue),
    sql`(${updates.dialogId} IS NULL OR (
      (${updates.miniAppDelivery}->>'deadline')::bigint <= ${now.getTime()} AND
      (${updates.miniAppDelivery}->>'status' <> 'sending' OR ${updates.miniAppDue} <= ${now})
    ))`));
}

export function confirmMiniAppCallback(tx: Transaction, dialogId: string, messageId: string) {
  return tx.update(updates).set({ miniAppDue: null, miniAppDelivery: { status: "accepted" }, miniAppAccepted: true })
    .where(and(eq(updates.dialogId, dialogId), eq(updates.messageId, messageId),
      or(isNotNull(updates.miniAppDue), sql`${updates.miniAppDelivery}->>'status' = 'unconfirmed'`)));
}
