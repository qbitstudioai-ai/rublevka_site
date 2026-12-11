import "../../../events-original/app/season.css";
import "./[section]/storybook.css";
import { cookies } from "next/headers";
import { getSeasonAttributes } from "../../../events-original/lib/shared/season-assets";
import { PublicAssistant } from "@/components/guide/public-assistant";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";

export default async function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const preference = (await cookies()).get(privacyPreferenceCookie)?.value;

  return (
    <>
      <div {...getSeasonAttributes("site")}>{children}</div>
      {isPrivacyPreference(preference) && <PublicAssistant />}
    </>
  );
}
