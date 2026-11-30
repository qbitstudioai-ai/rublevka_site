import { cookies } from "next/headers";
import { GuestAssistant } from "@/components/GuestAssistant";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/lib/shared/privacy-preference";

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const connected = process.env.EVENTS_ASSISTANT_MOUNTED === "true";
  const preference = connected ? (await cookies()).get(privacyPreferenceCookie)?.value : undefined;

  return (
    <>
      {children}
      {(!connected || isPrivacyPreference(preference)) && <GuestAssistant connected={connected} />}
    </>
  );
}
