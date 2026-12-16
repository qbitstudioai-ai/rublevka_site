import type { Metadata } from "next";
import { cache } from "react";
import { GuestRulesPage } from "@/components/guide/guest-rules-page";
import { guestRulesHref, hasGuestRules } from "@/content/guest-rules";
import { rulesSearchFallback } from "@/content/search-fallbacks";
import { publicContent } from "@/server/cms/public";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import "../[section]/guide.css";
import "../legal.css";

export const dynamic = "force-dynamic";
const readContacts = cache(() => publicContent("contacts"));

export async function generateMetadata(): Promise<Metadata> {
  const contacts = await readContacts();
  return pageSearchMetadata(guestRulesHref, contacts.rulesSeo, rulesSearchFallback, hasGuestRules(contacts.guestInformation));
}

export default async function Page() {
  return <GuestRulesPage contacts={await readContacts()} />;
}
