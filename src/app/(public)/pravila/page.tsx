import type { Metadata } from "next";
import { cache } from "react";
import { GuestRulesPage, guestRulesDescription } from "@/components/guide/guest-rules-page";
import { guestRulesHref, guestRulesTitle, hasGuestRules } from "@/content/guest-rules";
import { publicContent } from "@/server/cms/public";
import { isIndexingEnabled } from "@/server/site-url";
import "../[section]/guide.css";
import "../legal.css";

export const dynamic = "force-dynamic";
const readContacts = cache(() => publicContent("contacts"));

export async function generateMetadata(): Promise<Metadata> {
  const contacts = await readContacts();
  return {
    title: guestRulesTitle,
    description: guestRulesDescription,
    alternates: { canonical: guestRulesHref },
    robots: { index: isIndexingEnabled && hasGuestRules(contacts.guestInformation), follow: isIndexingEnabled },
  };
}

export default async function Page() {
  return <GuestRulesPage contacts={await readContacts()} />;
}
