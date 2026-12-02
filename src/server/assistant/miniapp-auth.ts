import { createHash, createPublicKey, verify, type KeyObject } from "node:crypto";
import { ApiError } from "./security";

const telegramKey = createPublicKey({
  key: Buffer.from("302a300506032b6570032100e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d", "hex"),
  format: "der", type: "spki",
});
export const miniAppSessionSeconds = 1800;
export const miniAppLaunchSeconds = 300;
const signatureFormat = /^[\w-]{86}={0,2}$/;
export const telegramBotId = /^[1-9]\d{0,15}$/;

export function miniAppProof(signature: string) {
  if (!signatureFormat.test(signature)) throw new ApiError(401, "invalid_launch");
  return createHash("sha256").update(Buffer.from(signature, "base64url")).digest("hex");
}

export function verifyMiniAppLaunch(raw: string, botId: string, now: number, publicKey: KeyObject = telegramKey) {
  const invalid = new ApiError(401, "invalid_launch");
  const fields = new Map<string, string>();
  for (const [key, value] of new URLSearchParams(raw)) {
    if (fields.has(key) || !/^[a-z_]+$/.test(key) || /[\r\n]/.test(value)) throw invalid;
    fields.set(key, value);
  }
  const signature = fields.get("signature") ?? "";
  const authDate = fields.get("auth_date") ?? "";
  const issued = Number(authDate);
  if (!telegramBotId.test(botId) || !/^\d{10}$/.test(authDate) || issued > now + 30 ||
      issued <= now - miniAppSessionSeconds || !/^[a-f0-9]{64}$/.test(fields.get("hash") ?? "")) throw invalid;
  const proof = miniAppProof(signature);
  fields.delete("hash");
  fields.delete("signature");
  const canonical = [...fields.keys()].sort().map((key) => key + "=" + fields.get(key)).join("\n");
  if (!verify(null, Buffer.from(botId + ":WebAppData\n" + canonical), publicKey, Buffer.from(signature, "base64url"))) throw invalid;
  let user;
  try { user = JSON.parse(fields.get("user") ?? "") as { id?: number; is_bot?: boolean } | null; }
  catch { throw invalid; }
  if (typeof user?.id !== "number" || !Number.isSafeInteger(user.id) || user.id < 1 ||
      user.id >= 2 ** 52 || (user.is_bot !== undefined && user.is_bot !== false)) throw invalid;
  return { userId: String(user.id), proof, issued };
}
