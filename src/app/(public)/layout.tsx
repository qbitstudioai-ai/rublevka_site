import { cookies } from "next/headers";
import { GuestAssistant } from "../../../events-original/components/GuestAssistant";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const preference = (await cookies()).get(privacyPreferenceCookie)?.value;

  return (
    <>
      {children}
      {isPrivacyPreference(preference) && <GuestAssistant />}
    </>
  );
}
