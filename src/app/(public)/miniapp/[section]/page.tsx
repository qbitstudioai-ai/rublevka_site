import { notFound } from "next/navigation";
import { BookingContent } from "@/components/booking/booking-content";
import { GuestGuide } from "@/components/guide/guide-page";
import { guideSection } from "@/components/guide/section-content";
import { LegalPage } from "@/components/legal/legal-page";
import { MiniAppEvents } from "@/components/miniapp/catalog";
import { TerritoryContent } from "@/components/territory-map/territory-content";
import { PersonalDataAgreementText, PrivacyPolicyText } from "@/content/legal-documents";
import { sectionIds } from "@/content/sections";
import { privacyLinks } from "../../../../../events-original/lib/shared/privacy-links";

export const dynamic = "force-dynamic";
export default async function Section({ params }: PageProps<"/miniapp/[section]">) {
  const { section } = await params;
  const id = sectionIds.find((candidate) => candidate === section);
  if (id) return <GuestGuide id={id} {...await guideSection(id)} mini />;
  switch (section) {
    case "karta":
      return <div className="guest-guide territory-page"><TerritoryContent mini /></div>;
    case "bronirovanie":
      return <BookingContent mini />;
    case "meropriyatiya":
      return <MiniAppEvents />;
    case "privacy-policy":
      return <LegalPage mini document={{ ...privacyLinks[0], description: "" }}><PrivacyPolicyText /></LegalPage>;
    case "soglashenie-ob-obrabotke-personalnyh-dannyh":
      return <LegalPage mini document={{ ...privacyLinks[1], description: "" }}><PersonalDataAgreementText /></LegalPage>;
    default:
      notFound();
  }
}
