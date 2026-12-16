import "../../../events-original/app/grove-shell.css";
import type { Metadata } from "next";

import { HomeStory } from "@/components/home/home-story";
import { publicContent } from "@/server/cms/public";
import { getSiteUrl } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const book = await publicContent("book");
  return pageSearchMetadata("/", book.seo, book, book.seo?.indexable ?? book.indexable);
}

export default function HomePage() {
  const siteUrl = getSiteUrl();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Рублевка",
    url: siteUrl.toString(),
    inLanguage: "ru-RU",
  } as const;

  return (
    <>
      <HomeStory />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
