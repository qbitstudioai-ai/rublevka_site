import "./[section]/storybook.css";
import { cookies } from "next/headers";
import { PublicAssistant } from "@/components/guide/public-assistant";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const preference = (await cookies()).get(privacyPreferenceCookie)?.value;

  return (
    <>
      {children}
      {isPrivacyPreference(preference) && <PublicAssistant />}
    </>
  );
}
