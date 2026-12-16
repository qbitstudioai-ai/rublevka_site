import type { Metadata } from "next";
import { cache } from "react";
import { PartnersPage } from "@/components/guide/partners-page";
import { catalogAsset, catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { getSeasonMedia } from "@/server/cms/season";
import { partnersPath } from "@/server/cms/partners";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { schemaImages } from "@/server/cms/published-schema";
import { JsonLd } from "../../../../events-original/components/JsonLd";
import { webPage } from "../../../../events-original/lib/shared/published-metadata";
import "../[section]/guide.css";
import "../[section]/lodging.css";
import "./partners.css";

export const dynamic = "force-dynamic";

const getPage = cache(async () => {
  const [page, media, seasonalPhoto] = await Promise.all([
    publicContent("partnery"), publicContent("media"), getSeasonMedia("partnery"),
  ]);
  const catalog = catalogFor(media.items);
  const photo = seasonalPhoto ?? catalogAsset(catalog, page.photo);
  return { page, catalog, photo };
});

export async function generateMetadata(): Promise<Metadata> {
  const { page, photo } = await getPage();
  return pageSearchMetadata(partnersPath, page.seo, page, page.seo?.indexable ?? page.indexable, photo);
}

export default async function Page() {
  const [{ page, catalog, photo }, contacts] = await Promise.all([getPage(), publicContent("contacts")]);
  const base = getSiteUrl();
  return (
    <>
      <PartnersPage page={page} catalog={catalog} bannerPhoto={photo} contact={contactLinks(contacts)} />
      {isIndexingEnabled && (page.seo?.indexable ?? page.indexable) && <JsonLd nodes={[{
        ...webPage(base, partnersPath, "CollectionPage", page.heading, page.description),
        image: schemaImages([photo]),
      }]} />}
    </>
  );
}
