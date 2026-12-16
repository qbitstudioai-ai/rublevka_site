import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { miniAppHref } from "@/content/miniapp";
import { accommodationHref, roomIds } from "@/content/stay-request";
import { isPublishedAccommodation } from "@/server/cms/model";
import { catalogAsset } from "@/server/cms/public";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { GuideFooter, GuideHeader } from "./guide-page";
import { guideSection } from "./section-content";
import { PhotoGallery } from "./gallery";
import { accommodationFacts } from "./accommodation-facts";
import { schemaImages } from "@/server/cms/published-schema";
import { JsonLd } from "../../../events-original/components/JsonLd";
import { complexRef, webPage } from "../../../events-original/lib/shared/published-metadata";

const loadAccommodation = cache(async (id: string) => {
  const room = roomIds.find((candidate) => candidate === id);
  if (!room) notFound();
  const { page, contact, catalog } = await guideSection("prozhivanie");
  const item = page.items.find((candidate) => candidate.room === room && isPublishedAccommodation(candidate));
  if (!item) notFound();
  return {
    item, room, contact, indexable: (page.seo?.indexable ?? page.indexable) && item.seo?.indexable !== false,
    description: item.publicDescription || item.description,
    cover: item.photo ? catalogAsset(catalog, item.photo) : undefined,
    photos: (item.gallery ?? []).map((photo) => catalogAsset(catalog, photo)),
  };
});

export async function accommodationMetadata(id: string, mini = false): Promise<Metadata> {
  const { item, room, description, indexable, cover } = await loadAccommodation(id);
  if (!mini) return pageSearchMetadata(accommodationHref(room), item.seo, {
    title: item.name, description,
  }, indexable, cover);
  return {
    title: item.seo?.title || item.name,
    description: item.seo?.description || description.replace(/\s+/gu, " ").slice(0, 160).trimEnd(),
    alternates: { canonical: accommodationHref(room) },
    robots: { index: !mini && isIndexingEnabled && indexable, follow: !mini && isIndexingEnabled },
  };
}

export async function AccommodationPage({ id, mini = false }: { id: string; mini?: boolean }) {
  const { item, room, contact, description, cover, photos, indexable } = await loadAccommodation(id);
  const booking = `/bronirovanie?room=${room}`;
  const bookingHref = mini ? miniAppHref(booking) : booking;
  const catalogHref = mini ? miniAppHref("/prozhivanie") : "/prozhivanie";
  const facts = accommodationFacts(item);
  const detail = facts.some(({ value }) => value === item.detail) ? undefined : item.detail;
  const houseBath = room === "dom-banya";
  const base = getSiteUrl();
  const path = accommodationHref(room);
  const entity = { "@id": new URL(path + "#accommodation", base).href };
  const occupancy = item.lodging?.maximumCapacity ?? item.lodging?.standardCapacity ?? item.lodging?.capacity;
  const accommodation = {
    "@type": "Accommodation", ...entity,
    name: item.name, description, url: new URL(path, base).href,
    image: schemaImages([cover, ...photos]),
    containedInPlace: complexRef(base),
    occupancy: occupancy ? { "@type": "QuantitativeValue", maxValue: occupancy } : undefined,
    numberOfBedrooms: item.lodging?.bedrooms,
    amenityFeature: item.lodging?.amenities
      ? [{ "@type": "LocationFeatureSpecification", name: item.lodging.amenities, value: true }] : undefined,
    additionalProperty: facts.filter(({ label }) => !/стоимость|цен[аы]|рубл/iu.test(label))
      .map(({ label, value }) => ({ "@type": "PropertyValue", name: label, value })),
  };
  return (
    <div className={mini ? "guest-guide" : "guest-guide storybook"}>
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      {!mini && <GuideHeader />}
      <main className="guide-body lodging-profile" id="guest-content">
        <div className="lodging-profile-title">
          <Link className="back-to-book" href={catalogHref}>← Все варианты проживания</Link>
          <h1>{item.name}</h1>
        </div>
        {cover && <PhotoGallery photos={[cover]} cover />}
        <div className="guide-editorial lodging-profile-info">
          {(facts.length > 0 || detail) && <section>
            <h2>Основные характеристики</h2>
            {detail && <p>{detail}</p>}
            {facts.length > 0 && <dl className="lodging-profile-facts">
              {facts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>}
          </section>}
          <section>
            <h2>Описание</h2>
            {houseBath && item.description !== description && <p>{item.description}</p>}
            <p>{description}</p>
          </section>
          {item.lodging?.amenities && <section>
            <h2>Удобства</h2>
            <p>{item.lodging.amenities}</p>
          </section>}
          {item.lodging?.restrictions && <section>
            <h2>Ограничения</h2>
            <p>{item.lodging.restrictions}</p>
          </section>}
          {houseBath ? <div className="guide-section-actions">
            <Link className="guide-action" href={bookingHref}>Выбрать даты</Link>
            <a className="guide-action" href={contact.tel}>Позвонить администратору</a>
          </div> : <Link className="guide-action" href={bookingHref}>Выбрать даты</Link>}
        </div>
        {photos.length > 0 && <section className="guide-details lodging-profile-gallery">
          <h2>Фотогалерея</h2>
          <PhotoGallery photos={photos} />
          <Link className="guide-action" href={bookingHref}>Выбрать даты</Link>
        </section>}
      </main>
      {!mini && <GuideFooter contact={contact} />}
      {!mini && isIndexingEnabled && indexable && <JsonLd nodes={[
        { ...webPage(base, path, "WebPage", item.name, description), mainEntity: accommodation },
      ]} />}
    </div>
  );
}
