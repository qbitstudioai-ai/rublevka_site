import type { Metadata } from "next";
import { cache } from "react";
import { PartnersPage } from "@/components/guide/partners-page";
import { catalogAsset, catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { getSeasonMedia } from "@/server/cms/season";
import { partnersPath } from "@/server/cms/partners";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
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
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: partnersPath },
    robots: { index: isIndexingEnabled && page.indexable, follow: isIndexingEnabled },
    openGraph: {
      type: "website",
      title: page.title,
      description: page.description,
      url: partnersPath,
      images: [{ url: photo.src, width: photo.width, height: photo.height, alt: photo.alt }],
    },
  };
}

export default async function Page() {
  const [{ page, catalog, photo }, contacts] = await Promise.all([getPage(), publicContent("contacts")]);
  const base = getSiteUrl();
  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.heading,
    description: page.description,
    inLanguage: "ru",
    url: new URL(partnersPath, base).href,
    image: new URL(photo.src, base).href,
  };
  return (
    <>
      <PartnersPage page={page} catalog={catalog} bannerPhoto={photo} contact={contactLinks(contacts)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
      }} />
    </>
  );
}
