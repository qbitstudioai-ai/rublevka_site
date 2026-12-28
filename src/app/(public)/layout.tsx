import "../../../events-original/app/season.css";
import "./[section]/storybook.css";
import { cookies, headers } from "next/headers";
import { getCurrentSeason } from "@/server/cms/season";
import { readPublicGuestContactSettings } from "@/server/cms/guest-contact";
import { getSeasonAttributes, getSeasonSectionBackground } from "../../../events-original/lib/shared/season-assets";
import { PublicAssistant } from "@/components/guide/public-assistant";
import { PrivacyBanner } from "../../../events-original/components/PrivacyBanner";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";
import { privacyReturnHeader } from "../../../events-original/lib/shared/privacy-preference";
import { miniAppPath } from "@/content/miniapp";
import {
  metrikaCounterHeader, metrikaUtmHeader, readMetrikaCounterId, readMetrikaUtmValues,
} from "../../../events-original/lib/shared/metrika";

const mobileBackgroundLcpRoutes = new Set([
  "/karta", "/galereya", "/prozhivanie", "/prozhivanie/cottage", "/banketnye-zaly",
]);

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [cookieStore, requestHeaders, season] = await Promise.all([cookies(), headers(), getCurrentSeason()]);
  const preference = cookieStore.get(privacyPreferenceCookie)?.value;
  const hasPreference = isPrivacyPreference(preference);
  const counterId = readMetrikaCounterId(requestHeaders.get(metrikaCounterHeader));
  const returnTo = requestHeaders.get(privacyReturnHeader) ?? "/";
  const pathname = returnTo.split("?", 1)[0];
  const miniApp = pathname === miniAppPath || pathname.startsWith(miniAppPath + "/");
  const seasonAttributes = getSeasonAttributes("site", season);
  const contacts = hasPreference && !miniApp ? await readPublicGuestContactSettings() : null;

  return (
    <>
      {mobileBackgroundLcpRoutes.has(pathname) && (
        <link rel="preload" as="image" href={getSeasonSectionBackground(season.season)}
          media="(max-width: 760px)" fetchPriority="high" />
      )}
      <div {...seasonAttributes} className={seasonAttributes.className + " public-privacy-surface"}>
        {children}
        {!miniApp && <PrivacyBanner pending={!hasPreference} returnTo={returnTo}
          counterId={counterId} utmValues={readMetrikaUtmValues(requestHeaders.get(metrikaUtmHeader))}
          preference={hasPreference ? preference : undefined} />}
      </div>
      {contacts && <PublicAssistant webEnabled={contacts.webEnabled} telegramEnabled={contacts.telegramEnabled}
        maxUrl={contacts.maxEnabled ? contacts.maxUrl : undefined} />}
    </>
  );
}
