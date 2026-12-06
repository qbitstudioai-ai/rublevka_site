"use server";

import { cookies, headers } from "next/headers";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";
import { miniAppEventsOrigin, miniAppEventsRequest } from "@/server/events/miniapp";
import { registrationTestEnabled } from "../../../../../events-original/lib/shared/registration-test-mode";
import type { RegisterResult } from "../../../../../events-original/lib/types";

export async function registerMiniAppParticipant(slug: string, value: unknown): Promise<RegisterResult> {
  const [requestHeaders, jar] = await Promise.all([headers(), cookies()]);
  if (!registrationTestEnabled(requestHeaders.get("host") ?? "") ||
      !registrationTestEnabled(new URL(miniAppEventsOrigin()).host) ||
      !isPrivacyPreference(jar.get(privacyPreferenceCookie)?.value)) {
    return { ok: false, message: "Приём заявок пока закрыт." };
  }
  return await miniAppEventsRequest<RegisterResult>({ event: slug }, { value }) ??
    { ok: false, message: "Мероприятие не найдено." };
}
