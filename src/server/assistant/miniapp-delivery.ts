import { and, eq, gt, isNotNull, lte, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { withAssistantSettings } from "./chat-store";
import { expireMiniAppDeliveries, finishMiniApp } from "./miniapp-receipts";
import { assistantDialogs as dialogs, assistantLeadContacts as contacts, assistantMessages as messages, assistantTelegramUpdates as updates } from "./schema";
import { telegramAvailable } from "./settings";

type Endpoint = { target: URL; secret: string };
const maxAttempts = 3;
const requestTimeout = 6000;
const leaseDuration = 8000;
const earlier = alias(updates, "earlier_miniapp");

async function claim() {
  return withAssistantSettings(async (tx, settings) => {
    if (!telegramAvailable(settings?.telegramEnabled ?? false)) return;
    const now = Date.now();
    const [row] = await tx.select({ receipt: updates, dialog: dialogs }).from(updates)
      .innerJoin(dialogs, eq(dialogs.id, updates.dialogId))
      .where(and(lte(updates.miniAppDue, new Date(now)), notExists(tx.select({ id: earlier.messageId }).from(earlier)
        .where(and(eq(earlier.dialogId, updates.dialogId), isNotNull(earlier.miniAppDue), isNotNull(earlier.miniAppDelivery),
          sql`(${earlier.expiresAt}, ${earlier.messageId}) < (${updates.expiresAt}, ${updates.messageId})`)))))
      .orderBy(updates.miniAppDue).limit(1).for("update", { of: dialogs, skipLocked: true });
    const state = row?.receipt.miniAppDelivery;
    if (!row || !state || !("body" in state)) return;
    const { dialog, receipt } = row;
    const entry = and(eq(updates.updateId, receipt.updateId), eq(updates.messageId, receipt.messageId),
      eq(updates.miniAppDue, receipt.miniAppDue!));
    if (dialog.closed || !dialog.telegramChatId || dialog.version !== state.version || dialog.owner !== state.owner) {
      await tx.update(updates).set(finishMiniApp(state, "cancelled")).where(entry);
      return;
    }
    const uncertain = state.uncertain || state.status === "sending";
    if (state.deadline <= now || state.attempts >= maxAttempts) {
      await tx.update(updates).set(finishMiniApp(state, uncertain ? "unconfirmed" : "failed")).where(entry);
      return;
    }
    const claimed = { ...state, uncertain, status: "sending" as const, attempts: state.attempts + 1 };
    const due = new Date(now + leaseDuration);
    const [saved] = await tx.update(updates).set({ miniAppDelivery: claimed, miniAppDue: due })
      .where(entry).returning({ id: updates.messageId });
    if (saved) return { receipt: receipt.updateId, dialogId: dialog.id, messageId: saved.id, state: claimed, due };
  });
}

type Job = NonNullable<Awaited<ReturnType<typeof claim>>>;
type Result = { status: "accepted" | "retrying" | "uncertain" | "failed"; retryAfter?: number };

function leasedReceipt(job: Job) {
  return and(eq(updates.updateId, job.receipt), eq(updates.messageId, job.messageId), eq(updates.miniAppDue, job.due),
    sql`${updates.miniAppDelivery}->>'status' = 'sending' AND
        (${updates.miniAppDelivery}->>'attempts')::int = ${job.state.attempts}`);
}

async function start(job: Job, endpoint: Endpoint, upstream: typeof fetch) {
  return withAssistantSettings(async (tx, settings) => {
    if (!telegramAvailable(settings?.telegramEnabled ?? false)) return;
    const entry = leasedReceipt(job);
    const [dialog] = await tx.select({ id: dialogs.id }).from(dialogs).where(and(eq(dialogs.id, job.dialogId),
        eq(dialogs.version, job.state.version), eq(dialogs.owner, job.state.owner), eq(dialogs.closed, false),
        isNotNull(dialogs.telegramChatId))).for("update");
    if (!dialog) return;
    const [lease] = await tx.select({ id: updates.messageId }).from(updates).where(entry);
    if (!lease) return;
    if (job.state.leadId) {
      const [lead] = await tx.select({ status: contacts.status }).from(contacts).where(and(
        eq(contacts.leadId, job.state.leadId), eq(contacts.dialogId, job.dialogId), eq(contacts.version, job.state.version),
        gt(contacts.expiresAt, new Date()),
      ));
      if (lead?.status !== job.state.contact && !(lead?.status === "approved" && job.state.contact === "ready")) {
        await tx.update(updates).set(finishMiniApp(job.state, "cancelled")).where(entry);
        return;
      }
    }
    const now = Date.now();
    const budget = Math.min(requestTimeout, job.state.deadline - now, job.due.getTime() - now - 1000);
    if (budget <= 0) return;
    // Start the request while the dialog is still locked, then release the lock before awaiting HTTP.
    return { outcome: send(job, endpoint, upstream, budget) };
  });
}

async function send(job: Job, endpoint: Endpoint, upstream: typeof fetch, budget: number): Promise<Result> {
  try {
    const response = await upstream(endpoint.target, {
      method: "POST", cache: "no-store", redirect: "manual",
      signal: AbortSignal.timeout(budget),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + endpoint.secret, "Idempotency-Key": job.messageId },
      body: job.state.body,
    });
    if (response.body) void response.body.cancel().catch(() => {});
    if (response.ok) return { status: "accepted" };
    if (response.status === 429 || response.status === 503) {
      const retry = response.headers.get("retry-after") ?? "";
      const retryAfter = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
      return { status: "retrying", retryAfter: Number.isFinite(retryAfter) ? retryAfter : 0 };
    }
    return { status: response.status >= 500 || response.status === 408 ? "uncertain" : "failed" };
  } catch {
    return { status: "uncertain" };
  }
}

async function finish(job: Job, result: Result) {
  await withAssistantSettings(async (tx) => {
    await tx.select({ id: dialogs.id }).from(dialogs).where(eq(dialogs.id, job.dialogId)).for("update");
    const entry = leasedReceipt(job);
    const uncertain = job.state.uncertain || result.status === "uncertain";
    const next = Date.now() + Math.max(1000 * 2 ** job.state.attempts, result.retryAfter ?? 0);
    if ((result.status === "retrying" || result.status === "uncertain") &&
        job.state.attempts < maxAttempts && next < job.state.deadline) {
      await tx.update(updates).set({ miniAppDelivery: { ...job.state, status: result.status, uncertain }, miniAppDue: new Date(next) }).where(entry);
      return;
    }
    const status = result.status === "accepted" ? "accepted" : uncertain ? "unconfirmed" : "failed";
    const [finished] = await tx.update(updates).set(finishMiniApp(job.state, status)).where(entry).returning({ id: updates.messageId });
    if (finished && status === "failed" && !job.state.contact) {
      await tx.update(messages).set({ status: "failed" }).where(and(
        eq(messages.dialogId, job.dialogId), eq(messages.id, job.messageId), eq(messages.status, "pending"),
      ));
    }
  });
}

export async function runMiniAppDelivery(endpoint: Endpoint, upstream = fetch) {
  await expireMiniAppDeliveries();
  const job = await claim();
  if (!job) return;
  const started = await start(job, endpoint, upstream);
  if (started) await finish(job, await started.outcome);
}

const worker = globalThis as typeof globalThis & { rublevkaMiniAppDelivery?: NodeJS.Timeout };

export function startMiniAppDelivery(endpoint: Endpoint) {
  if (worker.rublevkaMiniAppDelivery) return;
  let running = false;
  const pump = async () => {
    if (running) return;
    running = true;
    try {
      const batch = await Promise.allSettled(Array.from({ length: 4 }, () => runMiniAppDelivery(endpoint)));
      if (batch.some((result) => result.status === "rejected")) console.error("Mini App delivery could not access the queue");
    } finally { running = false; }
  };
  worker.rublevkaMiniAppDelivery = setInterval(pump, 1000);
  worker.rublevkaMiniAppDelivery.unref();
}
