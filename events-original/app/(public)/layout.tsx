import "../season.css";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { GuestAssistant } from "@/components/GuestAssistant";
import { getSeasonAttributes } from "@/lib/shared/season-assets";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/lib/shared/privacy-preference";

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const connected = process.env.EVENTS_ASSISTANT_MOUNTED === "true";
  if (!connected) await connection();
  const preference = connected ? (await cookies()).get(privacyPreferenceCookie)?.value : undefined;

  return (
    <>
      <div {...getSeasonAttributes("events")}>{children}</div>
      {(!connected || isPrivacyPreference(preference)) && <GuestAssistant connected={connected} />}
    </>
  );
}
