import type { Metadata } from "next";

import { GuideFooter, GuideHeader } from "@/components/guide/guide-page";
import { TerritoryContent, mapTitle as title } from "@/components/territory-map/territory-content";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";

import "../[section]/guide.css";
import "./territory.css";

const description = "Интерактивная карта Рублевки. Найдите дома, беседки, банкетные залы, бассейны и другие объекты на территории комплекса.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/karta" },
  robots: { index: isIndexingEnabled, follow: isIndexingEnabled },
};

export default function MapPage() {
  const url = new URL("/karta", getSiteUrl()).href;
  const schema = {
    "@context": "https://schema.org",
    "@type": "Map",
    name: `${title} «Рублевка»`,
    description,
    inLanguage: "ru-RU",
    url,
  };

  return (
    <div className="guest-guide territory-page storybook">
      <a className="guide-skip" href="#territory-content">К карте</a>
      <GuideHeader id="karta" />
      <TerritoryContent />
      <GuideFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
