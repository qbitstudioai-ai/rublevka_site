import type { Metadata } from "next";
import { GuestRulesPage, guestRulesDescription } from "@/components/guide/guest-rules-page";
import { guestRulesHref, guestRulesTitle } from "@/content/guest-rules";
import { publicContent } from "@/server/cms/public";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: guestRulesTitle,
  description: guestRulesDescription,
  alternates: { canonical: guestRulesHref },
  robots: { index: false, follow: false },
};

export default async function Page() {
  return <GuestRulesPage contacts={await publicContent("contacts")} mini />;
}
