import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError, canonicalJson } from "./security";

const version = "v2:";
const unversioned = /^[a-f0-9]{64}$/;

export function receiptKey() {
  const key = process.env.ASSISTANT_RECEIPT_KEY;
  const otherKeys = [
    process.env.ASSISTANT_N8N_WEBHOOK_KEY, process.env.ASSISTANT_MINIAPP_WEBHOOK_KEY,
    process.env.ASSISTANT_N8N_CALLBACK_KEY, process.env.ASSISTANT_OPERATOR_KEY,
    process.env.ASSISTANT_KNOWLEDGE_KEY, process.env.ASSISTANT_EVENTS_KEY,
    process.env.ASSISTANT_TELEGRAM_CLIENT_KEY, process.env.ASSISTANT_TELEGRAM_DELIVERY_KEY,
    process.env.ASSISTANT_LEAD_PHONE_KEY, process.env.ASSISTANT_LEAD_DELIVERY_KEY,
    process.env.RUBLEVKA_TELEGRAM_WEBHOOK_SECRET, process.env.RUBLEVKA_MIRROR_WEBHOOK_KEY,
    process.env.RUBLEVKA_CONSULTATION_WEBHOOK_KEY,
    process.env.ASSISTANT_RECEIPT_LEGACY_KEY,
  ];
  return key && /^[A-Za-z0-9_-]{32,128}$/.test(key) && !otherKeys.includes(key) ? key : null;
}

function hmac(key: string, value: string) {
  return createHmac("sha256", key).update(value).digest();
}

export function receiptFingerprint(dialogId: string, kind: string, input: object) {
  const key = receiptKey();
  if (!key) throw new ApiError(503, "receipt_key_unavailable");
  return version + hmac(key, canonicalJson({ dialogId, kind, input })).toString("hex");
}

export function verifyReceiptFingerprint(
  existing: string | null, dialogId: string, sessionHash: string, kind: string, input: object,
): { upgrade?: string } {
  if (existing?.length === version.length + 64 && existing.startsWith(version) &&
      unversioned.test(existing.slice(version.length))) {
    const expected = receiptFingerprint(dialogId, kind, input);
    if (timingSafeEqual(Buffer.from(existing), Buffer.from(expected))) return {};
  }
  const until = Date.parse(process.env.ASSISTANT_RECEIPT_LEGACY_UNTIL ?? "");
  if (existing?.length === 64 && unversioned.test(existing) && Date.now() < until) {
    const body = canonicalJson(input);
    const digest = Buffer.from(existing, "hex");
    const legacy = process.env.ASSISTANT_RECEIPT_LEGACY_KEY;
    // Installations without a webhook key previously used the dialog's session hash.
    if (timingSafeEqual(digest, hmac(sessionHash, body)) ||
        (legacy && timingSafeEqual(digest, hmac(legacy, body))))
      return { upgrade: receiptFingerprint(dialogId, kind, input) };
  }
  throw new ApiError(409, "id_conflict");
}
