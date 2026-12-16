import "../../../events-original/app/grove-shell.css";
import type { Metadata } from "next";

import { HomeStory } from "@/components/home/home-story";
import { publicContent } from "@/server/cms/public";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { siteEntities } from "@/server/cms/published-schema";
import { JsonLd } from "../../../events-original/components/JsonLd";
import { webPage } from "../../../events-original/lib/shared/published-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const book = await publicContent("book");
  return pageSearchMetadata("/", book.seo, book, book.seo?.indexable ?? book.indexable);
}

export default async function HomePage() {
  const book = await publicContent("book");
  const indexable = isIndexingEnabled && (book.seo?.indexable ?? book.indexable);

  return (
    <>
      <HomeStory />
      {indexable && <JsonLd nodes={[
        ...await siteEntities(),
        webPage(getSiteUrl(), "/", "WebPage", "Загородный комплекс «Рублевка»", book.description),
      ]} />}
    </>
  );
}
