import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuestGuide } from "@/components/guide/guide-page";
import { guideSection } from "@/components/guide/section-content";
import { catalogAsset } from "@/server/cms/public";
import { sectionIds, type SectionId } from "@/content/sections";

import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { schemaImages, siteEntities } from "@/server/cms/published-schema";
import { JsonLd } from "../../../../events-original/components/JsonLd";
import { webPage } from "../../../../events-original/lib/shared/published-metadata";
import "./guide.css";
import "./lodging.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ section: string }> };
async function sectionId({ params }: Props): Promise<SectionId> {
  const { section } = await params;
  const id = sectionIds.find((s) => s === section);
  if (!id) notFound();
  return id;
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const id = await sectionId(props);
  const { page, catalog, bannerPhoto } = await guideSection(id);
  return pageSearchMetadata("/" + id, page.seo, page, page.seo?.indexable ?? page.indexable,
    bannerPhoto ?? catalogAsset(catalog, page.photo));
}
export default async function Page(props: Props) {
  const id = await sectionId(props);
  const { page, contact: reception, catalog, bannerPhoto } = await guideSection(id);
  const indexable = isIndexingEnabled && (page.seo?.indexable ?? page.indexable);
  const type = id === "galereya" ? "ImageGallery" : id === "kontakty" ? "ContactPage" : "CollectionPage";
  return (
    <>
      <GuestGuide id={id} page={page} contact={reception} catalog={catalog} bannerPhoto={bannerPhoto} />
      {indexable && <JsonLd nodes={[
        ...(id === "kontakty" ? await siteEntities() : []),
        {
          ...webPage(getSiteUrl(), "/" + id, type, page.heading, page.description),
          image: schemaImages([bannerPhoto ?? catalogAsset(catalog, page.photo),
            ...(page.gallery ?? []).map((media) => catalogAsset(catalog, media))]),
        },
      ]} />}
    </>
  );
}
