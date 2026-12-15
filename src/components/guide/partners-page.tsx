import { GuideFooter, GuideHeader, GuidePageHeading } from "./guide-page";
import type { MediaAsset } from "@/content/media";
import { PhotoGallery } from "./gallery";
import { catalogAsset, type contactLinks, type MediaCatalog } from "@/server/cms/public";
import {
  emptyPartnersText, partnerPhoneHref, partnerWebsiteHref, visibleDirections,
  type Partner, type PartnersDocument,
} from "@/server/cms/partners";

function PartnerEntry({ partner, catalog }: { partner: Partner; catalog: MediaCatalog }) {
  const phone = partnerPhoneHref(partner.phone);
  const website = partnerWebsiteHref(partner.website);
  const photos = partner.gallery?.map((id) => catalogAsset(catalog, id)) ?? [];
  return (
    <li className="partners-entry">
      <h3>{partner.name}</h3>
      {partner.description && <p>{partner.description}</p>}
      <div className="partners-entry-details">
        {(phone || partner.contact || website) && (
          <dl>
            {phone && <div><dt>Телефон</dt><dd><a href={phone}>{partner.phone}</a></dd></div>}
            {partner.contact && <div><dt>Контакт</dt><dd>{partner.contact}</dd></div>}
            {website && <div><dt>Адрес сайта</dt><dd><a href={website} target="_blank" rel="noopener noreferrer">{partner.website}</a></dd></div>}
          </dl>
        )}
        {photos.length > 0 && <div className="partners-entry-gallery">
          <PhotoGallery photos={photos} carousel />
        </div>}
      </div>
    </li>
  );
}

export function PartnersPage({
  page, catalog, contact, bannerPhoto, mini = false,
}: {
  page: PartnersDocument;
  catalog: MediaCatalog;
  bannerPhoto?: MediaAsset;
  contact?: ReturnType<typeof contactLinks>;
  mini?: boolean;
}) {
  const directions = visibleDirections(page);

  return (
    <div className={mini ? "guest-guide guide-partners" : "guest-guide guide-partners storybook"} data-section="partnery">
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      {!mini && <GuideHeader />}
      <main className="guide-body" id="guest-content">
        <GuidePageHeading
          page={{ heading: page.heading, caption: "" }}
          photo={bannerPhoto ?? catalogAsset(catalog, page.photo)} lodging={false} intro={page.subtitle}
          banner={{ heading: page.heading, subtitle: page.subtitle }}
        />
        <div className="guide-divider" aria-hidden="true" />
        <div className="guide-editorial guide-section-intro">
          <p className="guide-section-copy">{page.intro}</p>
        </div>
        {directions.length ? (
          <section className="guide-details guide-details--after-divider" aria-label="Направления деятельности">
            <div className="guide-objects partners-directions">
              {directions.map((direction) => (
                <article className="guide-object partners-direction" key={direction.id}>
                  <div className="guide-object-copy">
                    <h2>{direction.name}</h2>
                    {direction.description && <p>{direction.description}</p>}
                    <div className="guide-divider" aria-hidden="true" />
                    <ul className="partners-list">
                      {direction.partners.map((partner) => <PartnerEntry key={partner.id} partner={partner} catalog={catalog} />)}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : <p className="guide-editorial">{emptyPartnersText}</p>}
      </main>
      {!mini && <GuideFooter contact={contact} />}
    </div>
  );
}
