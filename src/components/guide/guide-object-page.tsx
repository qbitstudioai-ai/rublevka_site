import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type CSSProperties } from "react";
import { miniAppHref } from "@/content/miniapp";
import { guideObjectHref, isObjectGuideSection } from "@/content/sections";
import { catalogAsset } from "@/server/cms/public";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { PhotoGallery } from "./gallery";
import { GuestAction, GuideFooter, GuideHeader } from "./guide-page";
import { guideSection } from "./section-content";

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
  const storybook = !mini && object.section === "banketnye-zaly";
  const catalogHref = `/${object.section}`;
  const backLabel = object.section === "banya" ? "К банному комплексу" : "Все банкетные залы";
  const base = getSiteUrl();
  const url = new URL(guideObjectHref(object.section, id), base).href;
  const schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: item.name, description, url, inLanguage: "ru",
    image: [...new Set([...(cover ? [cover] : []), ...photos].map((photo) => new URL(photo.src, base).href))],
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Рублевка", item: base.href },
        { "@type": "ListItem", position: 2, name: page.heading, item: new URL(catalogHref, base).href },
        { "@type": "ListItem", position: 3, name: item.name, item: url },
      ],
    },
  };

  return (
    <div className={storybook ? "guest-guide storybook-preview" : "guest-guide"}>
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      {!mini && <GuideHeader id={object.section} />}
      <main
        className="guide-body lodging-profile"
        id="guest-content"
        style={storybook && cover ? {
          "--book-photo-width": `${cover.width}px`,
          "--book-photo-aspect": `${cover.width} / ${cover.height}`,
        } as CSSProperties : undefined}
      >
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
      {!mini && <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />}
    </div>
  );
}
