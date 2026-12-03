import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { isPrivacyPreference, privacyPreferenceCookie } from "../privacy-preference";
import { getSiteUrl } from "../site-url";
import { limitRate } from "./chat-store";
import { miniAppProof, verifyMiniAppLaunch } from "./miniapp-auth";
import { miniAppIdentity, openMiniAppSession } from "./miniapp-session";
import { ApiError, apiError, json, jsonBody } from "./security";
import { miniAppConfiguration } from "./miniapp-config";
import { readSettings, telegramAvailable, telegramPresentation } from "./settings";
import { miniAppMessage, miniAppTelegramHistory, miniAppTelegramMessage } from "./telegram-store";

const name = "rublevka_miniapp";
const path = "/api/miniapp";
const launchBody = z.strictObject({ initData: z.string().min(1).max(8192) });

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
    const config = miniAppConfiguration();
    if (!config) throw new ApiError(503, "channel_unavailable");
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
    return json(await miniAppTelegramMessage(userId, input, config.key), 202);
  } catch (error) { return apiError(error); }
}
