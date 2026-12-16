import type { Metadata } from "next";

import { GuideFooter, GuideHeader } from "@/components/guide/guide-page";
import { TerritoryContent, mapTitle as title } from "@/components/territory-map/territory-content";
import { getSiteUrl } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { publicContent } from "@/server/cms/public";
import { mapSearchFallback } from "@/content/search-fallbacks";

import "../[section]/guide.css";
import "./territory.css";

const { description } = mapSearchFallback;

export async function generateMetadata(): Promise<Metadata> {
  const { mapSeo } = await publicContent("contacts");
  return pageSearchMetadata("/karta", mapSeo, mapSearchFallback);
}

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
      <GuideHeader />
      <TerritoryContent />
      <GuideFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
