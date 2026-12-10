import type { Metadata } from "next";
import { cache } from "react";
import { PartnersPage } from "@/components/guide/partners-page";
import { catalogAsset, catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { partnersPath } from "@/server/cms/partners";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import "../[section]/guide.css";
import "../[section]/lodging.css";
import "./partners.css";

export const dynamic = "force-dynamic";

const getPage = cache(async () => {
  const [page, media] = await Promise.all([publicContent("partnery"), publicContent("media")]);
  return { page, catalog: catalogFor(media.items) };
});

export async function generateMetadata(): Promise<Metadata> {
  const { page, catalog } = await getPage();
  const photo = catalogAsset(catalog, page.photo);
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
  const [{ page, catalog }, contacts] = await Promise.all([getPage(), publicContent("contacts")]);
  const base = getSiteUrl();
  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.heading,
    description: page.description,
    inLanguage: "ru",
    url: new URL(partnersPath, base).href,
    image: new URL(catalogAsset(catalog, page.photo).src, base).href,
  };
  return (
    <>
      <PartnersPage page={page} catalog={catalog} contact={contactLinks(contacts)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
      }} />
    </>
  );
}
