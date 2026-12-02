import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { isPrivacyPreference, privacyPreferenceCookie } from "../privacy-preference";
import { getSiteUrl } from "../site-url";
import { db } from "../events/db";
import { limitRate } from "./chat-store";
import { miniAppProof, telegramBotId, verifyMiniAppLaunch } from "./miniapp-auth";
import { miniAppIdentity, openMiniAppSession } from "./miniapp-session";
import { ApiError, apiError, json, jsonBody } from "./security";
import { assistantTelegramUpdates } from "./schema";
import { readSettings, telegramAvailable, telegramConfiguration, telegramPresentation } from "./settings";
import { miniAppMessage, miniAppTelegramHistory, miniAppTelegramMessage } from "./telegram-store";

const name = "rublevka_miniapp";
const path = "/api/miniapp";
const launchBody = z.strictObject({ initData: z.string().min(1).max(8192) });

function configuration() {
  const botId = process.env.ASSISTANT_MINIAPP_BOT_ID ?? "";
  const secret = process.env.ASSISTANT_MINIAPP_WEBHOOK_KEY;
  const url = process.env.ASSISTANT_MINIAPP_WEBHOOK_URL;
  const telegram = telegramConfiguration();
  if (!process.env.DATABASE_URL || !telegram || !telegramBotId.test(botId) || !secret || secret.length < 32 ||
      [telegram.client, telegram.delivery, process.env.ASSISTANT_OPERATOR_KEY, process.env.ASSISTANT_N8N_CALLBACK_KEY,
        process.env.ASSISTANT_N8N_WEBHOOK_KEY, process.env.ASSISTANT_KNOWLEDGE_KEY, process.env.ASSISTANT_LEAD_DELIVERY_KEY,
        process.env.ASSISTANT_LEAD_PHONE_KEY, process.env.ASSISTANT_EVENTS_KEY].includes(secret) ||
      !url || !URL.canParse(url)) throw new ApiError(503, "channel_unavailable");
  const target = new URL(url);
  const local = process.env.NODE_ENV !== "production" && target.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  if ((!local && target.protocol !== "https:") || target.username || target.password || target.hash)
    throw new ApiError(503, "channel_unavailable");
  return { botId, secret, target, key: telegram.client };
}

export async function miniAppRequest(request: Request, operation: string) {
  try {
    const origin = request.headers.get("origin");
    const ownOrigin = process.env.NODE_ENV !== "production" && !process.env.SITE_URL
      ? new URL(request.url).origin : getSiteUrl().origin;
    const fetchSite = request.headers.get("sec-fetch-site");
    if (request.headers.get("x-miniapp-client") !== "telegram" ||
        (fetchSite !== null && fetchSite !== "same-origin") ||
        (request.method === "POST" ? origin !== ownOrigin : origin !== null && origin !== ownOrigin))
      throw new ApiError(403, "invalid_origin");
    const jar = await cookies();
    if (!isPrivacyPreference(jar.get(privacyPreferenceCookie)?.value)) throw new ApiError(403, "privacy_required");
    const config = configuration();
    const token = jar.get(name)?.value;
    if (operation === "session" && request.method === "POST") {
      const { initData } = launchBody.parse(await jsonBody(request, 16384));
      const now = Math.floor(Date.now() / 1000);
      const launch = verifyMiniAppLaunch(initData, config.botId, now);
      await limitRate("miniapp:launch:" + createHmac("sha256", config.key).update(launch.userId).digest("hex"), 20);
      const settings = await readSettings();
      if (!telegramAvailable(settings.telegramEnabled)) throw new ApiError(503, "channel_unavailable");
      const { greeting, contact } = await telegramPresentation(settings);
      const session = await openMiniAppSession(launch, token, now);
      if (session) jar.set(name, session.token, {
        httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path, maxAge: session.maxAge,
      });
      return json({ greeting, contact });
    }

    if (operation !== "messages") throw new ApiError(404, "not_found");
    const proof = miniAppProof(request.headers.get("x-miniapp-proof") ?? "");
    const userId = await miniAppIdentity(token, proof);
    if (request.method === "GET") return json(await miniAppTelegramHistory(userId, config.key));

    const input = miniAppMessage.parse(await jsonBody(request, 10000));
    const result = await miniAppTelegramMessage(userId, input, config.key);
    if (!result.dispatch) return result.accepted ? json({ status: "duplicate" }, 202) : json({ status: "delivery_unknown" }, 503);
    const { dispatch, receipt } = result;
    let accepted = false;
    try {
      const result = await fetch(config.target, {
        method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + config.secret, "Idempotency-Key": dispatch.id },
        body: JSON.stringify(dispatch),
      });
      accepted = result.ok;
      if (result.body) void result.body.cancel().catch(() => {});
    } catch { /* The remote workflow may already have accepted the event. */ }
    if (accepted) await db.update(assistantTelegramUpdates).set({ miniAppAccepted: true })
      .where(eq(assistantTelegramUpdates.updateId, receipt));
    return json({
      status: accepted ? "accepted" : "delivery_unknown",
      ...(dispatch.contact ? { contact: dispatch.contact } : {}),
    }, accepted ? 202 : 503);
  } catch (error) { return apiError(error); }
}
