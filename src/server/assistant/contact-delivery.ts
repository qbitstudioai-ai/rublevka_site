import { and, eq, gt, isNotNull, lt, lte, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { withAssistantSettings } from "./chat-store";
import {
  assistantContactDeliveries as deliveries, assistantDialogs as dialogs, assistantLeadContacts as contacts,
} from "./schema";
import { telegramAvailable } from "./settings";

type Endpoint = { target: URL; secret: string };
type Settings = NonNullable<Parameters<Parameters<typeof withAssistantSettings>[0]>[1]>;
const maxAttempts = 3;
const requestTimeout = 125_000;
const leaseDuration = 135_000;
const minimumLease = 130_000;
const earlier = alias(deliveries, "earlier_contact_delivery");

export function contactWebhookConfiguration(): Endpoint | null {
  const secret = process.env.ASSISTANT_N8N_WEBHOOK_KEY;
  const url = process.env.ASSISTANT_CONTACT_WEBHOOK_URL;
  if (!process.env.DATABASE_URL || !secret || !url || !URL.canParse(url)) return null;
  const target = new URL(url);
  const local = process.env.NODE_ENV !== "production" && target.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  if ((!local && target.protocol !== "https:") || target.username || target.password || target.hash) return null;
  const path = target.pathname.replace(/\/+$/, "");
  for (const other of [process.env.ASSISTANT_N8N_WEBHOOK_URL, process.env.ASSISTANT_MINIAPP_WEBHOOK_URL]) {
    if (!other || !URL.canParse(other)) continue;
    const textWebhook = new URL(other);
    if (textWebhook.origin === target.origin && textWebhook.pathname.replace(/\/+$/, "") === path) return null;
  }
  return { target, secret };
}

function enabled(channel: "web" | "telegram", settings?: Settings) {
  return channel === "telegram" ? telegramAvailable(settings?.telegramEnabled ?? false)
    : settings?.enabled === true && process.env.ASSISTANT_CHAT_ENABLED === "true";
}

function matchesContact(current: typeof contacts.$inferSelect["status"], intended: "ready" | "invalid") {
  return current === intended || (current === "approved" && intended === "ready");
}

async function claim() {
  return withAssistantSettings(async (tx, settings) => {
    const now = new Date();
    const [row] = await tx.select({ delivery: deliveries, lead: contacts, dialog: dialogs }).from(deliveries)
      .innerJoin(contacts, eq(deliveries.leadId, contacts.leadId))
      .innerJoin(dialogs, eq(contacts.dialogId, dialogs.id))
      .where(and(lte(deliveries.dueAt, now), gt(contacts.expiresAt, now), notExists(
        tx.select({ id: earlier.id }).from(earlier).where(and(eq(earlier.leadId, deliveries.leadId),
          isNotNull(earlier.dueAt), lt(earlier.sequence, deliveries.sequence))),
      ))).orderBy(deliveries.dueAt, deliveries.sequence).limit(1).for("update", { of: dialogs, skipLocked: true });
    if (!row) return;
    const { delivery, lead, dialog } = row;
    const entry = and(eq(deliveries.id, delivery.id), eq(deliveries.dueAt, delivery.dueAt!));
    if (!delivery.body) {
      await tx.update(deliveries).set({ dueAt: null }).where(entry);
      return;
    }
    if (!enabled(dialog.channel, settings) || dialog.closed || dialog.version !== lead.version ||
        !matchesContact(lead.status, delivery.contact)) {
      await tx.update(deliveries).set({ status: "cancelled", body: null, dueAt: null }).where(entry);
      return;
    }
    const deadline = Math.min(lead.expiresAt.getTime(), dialog.expiresAt.getTime());
    const uncertain = delivery.uncertain || delivery.status === "sending";
    if (delivery.attempts >= maxAttempts || deadline <= Date.now()) {
      await tx.update(deliveries).set({ status: uncertain ? "unconfirmed" : "failed", body: null, dueAt: null }).where(entry);
      return;
    }
    const dueAt = new Date(Date.now() + leaseDuration);
    const attempts = delivery.attempts + 1;
    const [lease] = await tx.update(deliveries).set({ status: "sending", dueAt, attempts, uncertain })
      .where(entry).returning({ id: deliveries.id });
    if (!lease) return;
    return { id: lease.id, dueAt, attempts, uncertain, deadline, body: delivery.body, contact: delivery.contact,
      leadId: lead.leadId, dialogId: dialog.id, version: dialog.version, owner: dialog.owner, channel: dialog.channel };
  });
}

type Job = NonNullable<Awaited<ReturnType<typeof claim>>>;
type Result = { outcome: "accepted" | "failed" | "retrying" | "uncertain"; retryAfter?: number };

function leased(job: Job) {
  return and(eq(deliveries.id, job.id), eq(deliveries.dueAt, job.dueAt),
    eq(deliveries.attempts, job.attempts), eq(deliveries.status, "sending"));
}

async function send(job: Job, endpoint: Endpoint, upstream: typeof fetch, budget: number): Promise<Result> {
  try {
    const result = await upstream(endpoint.target, {
      method: "POST", cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(budget),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + endpoint.secret, "Idempotency-Key": job.id },
      body: job.body,
    });
    if (result.body) void result.body.cancel().catch(() => {});
    if (result.status === 200) return { outcome: "accepted" };
    if (result.status === 429 || result.status === 503) {
      const retry = result.headers.get("retry-after") ?? "";
      const retryAfter = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
      return { outcome: "retrying", retryAfter: Number.isFinite(retryAfter) ? retryAfter : 0 };
    }
    return { outcome: result.status >= 500 || result.status === 408 || result.ok ? "uncertain" : "failed" };
  } catch {
    return { outcome: "uncertain" };
  }
}

async function start(job: Job, endpoint: Endpoint, upstream: typeof fetch) {
  return withAssistantSettings(async (tx, settings) => {
    if (!enabled(job.channel, settings)) return;
    const [dialog] = await tx.select({ id: dialogs.id }).from(dialogs).where(and(eq(dialogs.id, job.dialogId),
      eq(dialogs.version, job.version), eq(dialogs.owner, job.owner), eq(dialogs.closed, false),
      gt(dialogs.expiresAt, new Date()))).for("update");
    if (!dialog) return;
    const entry = leased(job);
    const [lead] = await tx.select({ status: contacts.status }).from(deliveries)
      .innerJoin(contacts, eq(deliveries.leadId, contacts.leadId)).where(and(entry,
        eq(contacts.leadId, job.leadId), eq(contacts.dialogId, job.dialogId),
        eq(contacts.version, job.version), gt(contacts.expiresAt, new Date())));
    if (!lead || !matchesContact(lead.status, job.contact)) {
      await tx.update(deliveries).set({ status: "cancelled", body: null, dueAt: null }).where(entry);
      return;
    }
    const now = Date.now();
    const budget = Math.min(requestTimeout, job.deadline - now);
    if (budget <= 0 || job.dueAt.getTime() - now < minimumLease) return;
    // Keep the dialog locked through request initiation, then release it for n8n callbacks.
    return { result: send(job, endpoint, upstream, budget) };
  });
}

export async function runContactDelivery(endpoint: Endpoint, upstream = fetch) {
  const job = await claim();
  if (!job) return;
  const started = await start(job, endpoint, upstream);
  if (!started) return;
  const { outcome, retryAfter } = await started.result;
  const retryable = outcome === "retrying" || outcome === "uncertain";
  const uncertain = job.uncertain || outcome === "uncertain";
  const next = Math.max(job.dueAt.getTime(), Date.now() + (retryAfter ?? 0));
  await withAssistantSettings(async (tx) => {
    await tx.select({ id: dialogs.id }).from(dialogs).where(eq(dialogs.id, job.dialogId)).for("update");
    if (retryable && job.attempts < maxAttempts && next < job.deadline) {
      await tx.update(deliveries).set({ status: outcome, uncertain, dueAt: new Date(next) }).where(leased(job));
      return;
    }
    const status = outcome === "accepted" ? outcome : uncertain ? "unconfirmed" : "failed";
    // A follow-up submission must also respect the remote lock after an ambiguous last attempt.
    const dueAt = retryable && job.dueAt.getTime() > Date.now() ? job.dueAt : null;
    await tx.update(deliveries).set({ status, uncertain, dueAt, body: null }).where(leased(job));
  });
}

const worker = globalThis as typeof globalThis & { rublevkaContactDelivery?: NodeJS.Timeout };

export function startContactDelivery(endpoint: Endpoint) {
  if (worker.rublevkaContactDelivery) return;
  let running = 0;
  worker.rublevkaContactDelivery = setInterval(() => {
    const available = 4 - running;
    for (let index = 0; index < available; index++) {
      running++;
      void runContactDelivery(endpoint)
        .catch(() => console.error("Contact delivery could not access the queue"))
        .finally(() => { running--; });
    }
  }, 1000);
  worker.rublevkaContactDelivery.unref();
}
