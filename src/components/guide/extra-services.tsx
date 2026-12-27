import Link from "next/link";
import type { ReactNode } from "react";
import type { MediaAsset } from "@/content/media";
import {
  extraServicePrice, extraServicesCategoryHref, extraServicesDescription, extraServicesPath, extraServicesTitle,
} from "@/content/extra-services";
import { isPublishedExtraServicesCategory, type ExtraService, type ExtraServicesCategory, type ExtraServicesDocument } from "@/server/cms/extra-services";
import { catalogAsset, contactLinks, type MediaCatalog } from "@/server/cms/public";
import { EventDetailsScroll } from "../../../events-original/components/EventDetailsScroll";
import { MediaFrame } from "../ui/media-frame";
import { PhotoGallery } from "./gallery";
import { GuideFooter, GuideHeader, GuidePageHeading } from "./guide-page";

type Contact = ReturnType<typeof contactLinks>;

function ExtraServicesShell({ contact, children }: { contact: Contact; children: ReactNode }) {
  return (
    <div className="guest-guide storybook guide-extra-services" data-section="dop-uslugi">
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      <GuideHeader />
      <main className="guide-body" id="guest-content">{children}</main>
      <GuideFooter contact={contact} />
    </div>
  );
}

export function ExtraServicesIndex({ page, catalog, contact, bannerPhoto }: {
  page: ExtraServicesDocument;
  catalog: MediaCatalog;
  contact: Contact;
  bannerPhoto?: MediaAsset;
}) {
  const categories = page.categories.filter(isPublishedExtraServicesCategory);
  return (
    <ExtraServicesShell contact={contact}>
      <GuidePageHeading page={{ heading: extraServicesTitle, caption: "" }} lodging banner={undefined}
        intro={extraServicesDescription} photo={bannerPhoto} />
      <div className="guide-divider" aria-hidden="true" />
      <section className="guide-details guide-details--after-divider guide-extra-categories" aria-labelledby="detail-title">
        <h2 className="visually-hidden" id="detail-title">Тематики услуг</h2>
        {categories.length === 0 ? <p className="guide-editorial extra-services-empty">Дополнительные услуги пока не представлены.</p> : (
          <div className="guide-objects">
            {categories.map((category) => (
              <article className="guide-object" key={category.id} data-photo={Boolean(category.photo)}>
                {category.photo && <MediaFrame asset={catalogAsset(catalog, category.photo)}
                  sizes="(max-width: 760px) 92vw, (width < 1000px) 48vw, 28vw" />}
                <div className="guide-object-copy">
                  <h3>{category.name}</h3>
                  <div className="lodging-card-actions">
                    <Link className="guide-action lodging-more" href={extraServicesCategoryHref(category.id)}
                      aria-label={`Смотреть услуги: ${category.name}`}>Смотреть услуги</Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </ExtraServicesShell>
  );
}

function ExtraServiceCard({ service, catalog }: { service: ExtraService; catalog: MediaCatalog }) {
  const photos = service.gallery.map((id) => catalogAsset(catalog, id));
  return (
    <article className="guide-object extra-service" data-photo={photos.length > 0}>
      {photos.length > 0 && <PhotoGallery photos={photos} carousel />}
      <div className="guide-object-copy">
        <h3>{service.name}</h3>
        <p className="extra-service-price">
          <strong>{extraServicePrice(service.price)}</strong>
          <span>{service.priceNote}</span>
        </p>
        <EventDetailsScroll title={service.name} text={service.description}
          heading="Подробнее об услуге" triggerClassName="guide-action"
          triggerLabel={`Подробнее: ${service.name}`} />
      </div>
    </article>
  );
}

export function ExtraServicesCategoryPage({ category, catalog, contact }: {
  category: ExtraServicesCategory;
  catalog: MediaCatalog;
  contact: Contact;
}) {
  const services = category.services.filter(({ visible }) => visible);
  return (
    <ExtraServicesShell contact={contact}>
      <header className="guide-details guide-details--after-divider extra-services-category-heading">
        <Link href={extraServicesPath}>← Все тематики</Link>
        <h1>{category.name}</h1>
      </header>
      <div className="guide-divider" aria-hidden="true" />
      <section className="guide-details guide-details--after-divider" aria-labelledby="detail-title">
        <h2 className="visually-hidden" id="detail-title">Услуги тематики</h2>
        <div className="guide-objects extra-service-grid">
          {services.map((service) => <ExtraServiceCard key={service.id} service={service} catalog={catalog} />)}
        </div>
      </section>
    </ExtraServicesShell>
  );
}
