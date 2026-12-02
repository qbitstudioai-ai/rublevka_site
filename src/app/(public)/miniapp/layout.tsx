import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TelegramShell } from "@/components/miniapp/telegram-shell";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";
import "../[section]/guide.css";
import "../[section]/lodging.css";
import "../karta/territory.css";
import "../bronirovanie/stay.css";
import "../legal.css";
import "./miniapp.css";

export const metadata: Metadata = {
  title: "Рублевка в Telegram",
  robots: { index: false, follow: false },
};

export default async function MiniAppLayout({ children }: { children: React.ReactNode }) {
  const preference = isPrivacyPreference((await cookies()).get(privacyPreferenceCookie)?.value);
  return <TelegramShell preference={preference}>{children}</TelegramShell>;
}
