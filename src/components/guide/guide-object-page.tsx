import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { miniAppHref } from "@/content/miniapp";
import { guideObjectHref, isObjectGuideSection } from "@/content/sections";
import { catalogAsset } from "@/server/cms/public";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { PhotoGallery } from "./gallery";
import { GuestAction, GuideFooter, GuideHeader } from "./guide-page";
import { guideSection } from "./section-content";
import { schemaImages } from "@/server/cms/published-schema";
import { JsonLd } from "../../../events-original/components/JsonLd";
import { complexRef, webPage } from "../../../events-original/lib/shared/published-metadata";

type ObjectRoute = { section: string; id: string };

const loadObject = cache(async (section: string, id: string) => {
  if (!isObjectGuideSection(section)) notFound();
  const { page, contact, catalog } = await guideSection(section);
  const item = page.items.find((candidate) => candidate.visible && candidate.id === id);
  if (!item) notFound();
  return {
    item, page, contact, section,
    description: item.publicDescription || item.description,
    cover: item.photo ? catalogAsset(catalog, item.photo) : undefined,
    photos: (item.gallery ?? []).map((photo) => catalogAsset(catalog, photo)),
  };
});

export async function guideObjectMetadata({ section, id }: ObjectRoute, mini = false): Promise<Metadata> {
  const object = await loadObject(section, id);
  if (!mini) return pageSearchMetadata(guideObjectHref(object.section, id), object.item.seo, {
    title: object.item.name, description: object.description,
  }, object.page.seo?.indexable ?? object.page.indexable, object.cover);
  return {
    title: object.item.name,
    description: object.description.replace(/\s+/gu, " ").slice(0, 160).trimEnd(),
    alternates: { canonical: guideObjectHref(object.section, id) },
    robots: { index: !mini && isIndexingEnabled && object.page.indexable, follow: !mini && isIndexingEnabled },
  };
}

export async function GuideObjectPage({ section, id, mini = false }: ObjectRoute & { mini?: boolean }) {
  const object = await loadObject(section, id);
  const { item, page, contact, description, cover, photos } = object;
  const catalogHref = `/${object.section}`;
  const backLabel = object.section === "banya" ? "К банному комплексу" : "Все банкетные залы";
  const base = getSiteUrl();
  const path = guideObjectHref(object.section, id);
  const entity = { "@id": new URL(path + "#place", base).href };
  const capacity = item.detail?.match(/^До (\d+) гост(?:ей|я)(?=\s|$)/iu)?.[1];
  const schema = {
    "@type": object.section === "banya" ? "Place" : "EventVenue", ...entity,
    name: item.name, description, url: new URL(path, base).href,
    image: schemaImages([cover, ...photos]), containedInPlace: complexRef(base),
    maximumAttendeeCapacity: capacity ? Number(capacity) : undefined,
  };

  return (
    <div className={!mini ? "guest-guide storybook" : "guest-guide"}>
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      {!mini && <GuideHeader />}
      <main className="guide-body lodging-profile" id="guest-content">
        <div className="lodging-profile-title">
          <Link className="back-to-book" href={mini ? miniAppHref(catalogHref) : catalogHref}>← {backLabel}</Link>
          <h1>{item.name}</h1>
        </div>
        {cover && <PhotoGallery photos={[cover]} cover />}
        <div className="guide-editorial lodging-profile-info">
          {item.detail && <section>
            <h2>Основные характеристики</h2>
            <p>{item.detail}</p>
          </section>}
          {description && <section>
            <h2>Описание</h2>
            <p>{description}</p>
          </section>}
          <GuestAction action="enquire" contact={contact} mini={mini} />
        </div>
        {photos.length > 0 && <section className="guide-details lodging-profile-gallery">
          <h2>Фотогалерея</h2>
          <PhotoGallery photos={photos} />
          <GuestAction action="enquire" contact={contact} mini={mini} />
        </section>}
      </main>
      {!mini && <GuideFooter contact={contact} />}
      {!mini && isIndexingEnabled && (page.seo?.indexable ?? page.indexable) && item.seo?.indexable !== false &&
        <JsonLd nodes={[{ ...webPage(base, path, "WebPage", item.name, description), mainEntity: schema }]} />}
    </div>
  );
}
