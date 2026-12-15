import "../season.css";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { GuestAssistant } from "@/components/GuestAssistant";
import { PrivacyBanner } from "@/components/PrivacyBanner";
import { forwardedSeasonHeader, getSeasonSelection, parseForwardedSeason, readSeasonSettings } from "@/lib/shared/season";
import { getSeasonAttributes } from "@/lib/shared/season-assets";
import { isPrivacyPreference, privacyPreferenceCookie, privacyReturnHeader } from "@/lib/shared/privacy-preference";

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const connected = process.env.EVENTS_ASSISTANT_MOUNTED === "true";
  if (!connected) await connection();
  const [cookieStore, requestHeaders] = connected
    ? await Promise.all([cookies(), headers()]) : [undefined, undefined];
  const preference = cookieStore?.get(privacyPreferenceCookie)?.value;
  // In mounted mode only the ingress site's proxy reaches the public layout.
  const forwarded = parseForwardedSeason(requestHeaders?.get(forwardedSeasonHeader) ?? null, process.env.NODE_ENV === "development");
  const season = forwarded ?? getSeasonSelection(readSeasonSettings(process.env));

  return (
    <>
      <div {...getSeasonAttributes("events", season)}>
        {children}
        {connected && <PrivacyBanner pending={!isPrivacyPreference(preference)}
          returnTo={requestHeaders?.get(privacyReturnHeader) ?? "/meropriyatiya"} />}
      </div>
      {(!connected || isPrivacyPreference(preference)) && <GuestAssistant connected={connected} />}
    </>
  );
}
