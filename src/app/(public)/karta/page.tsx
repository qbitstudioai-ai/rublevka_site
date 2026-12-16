import type { Metadata } from "next";

import { GuideFooter, GuideHeader } from "@/components/guide/guide-page";
import { TerritoryContent, mapTitle as title } from "@/components/territory-map/territory-content";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { publicContent } from "@/server/cms/public";
import { mapSearchFallback } from "@/content/search-fallbacks";
import { getSeasonMedia } from "@/server/cms/season";
import { JsonLd } from "../../../../events-original/components/JsonLd";
import { webPage } from "../../../../events-original/lib/shared/published-metadata";

import "../[section]/guide.css";
import "./territory.css";

const { description } = mapSearchFallback;

export async function generateMetadata(): Promise<Metadata> {
  const [{ mapSeo }, image] = await Promise.all([publicContent("contacts"), getSeasonMedia("map")]);
  return pageSearchMetadata("/karta", mapSeo, mapSearchFallback, true, image ?? undefined);
}

export default async function MapPage() {
  const { mapSeo } = await publicContent("contacts");
  const base = getSiteUrl();
  const map = { "@id": new URL("/karta#map", base).href };

  return (
    <div className="guest-guide territory-page storybook">
      <a className="guide-skip" href="#territory-content">К карте</a>
      <GuideHeader />
      <TerritoryContent />
      <GuideFooter />
      {isIndexingEnabled && mapSeo?.indexable !== false && <JsonLd nodes={[
        { ...webPage(base, "/karta", "WebPage", title, description), mainEntity: map },
        { "@type": "Map", ...map, name: title, description, url: new URL("/karta", base).href },
      ]} />}
    </div>
  );
}
