import { GuideFooter, GuideHeader, GuidePageHeading } from "./guide-page";
import type { MediaAsset } from "@/content/media";
import { MediaFrame } from "@/components/ui/media-frame";
import { catalogAsset, type contactLinks, type MediaCatalog } from "@/server/cms/public";
import {
  emptyPartnersText, partnerPhoneHref, partnerWebsiteHref, visibleDirections,
  type Partner, type PartnersDocument,
} from "@/server/cms/partners";

function PartnerEntry({ partner }: { partner: Partner }) {
  const phone = partnerPhoneHref(partner.phone);
  const website = partnerWebsiteHref(partner.website);
  return (
    <li className="partners-entry">
      <h3>{partner.name}</h3>
      {partner.description && <p>{partner.description}</p>}
      {(phone || partner.contact || website) && (
        <dl>
          {phone && <div><dt>Телефон</dt><dd><a href={phone}>{partner.phone}</a></dd></div>}
          {partner.contact && <div><dt>Контакт</dt><dd>{partner.contact}</dd></div>}
          {website && <div><dt>Адрес сайта</dt><dd><a href={website} target="_blank" rel="noopener noreferrer">{partner.website}</a></dd></div>}
        </dl>
      )}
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
                <article className="guide-object partners-direction" data-photo="true" key={direction.id}>
                  <MediaFrame asset={catalogAsset(catalog, direction.photo)} sizes={mini
                    ? "(max-width: 720px) 100vw, 720px"
                    : "(max-width: 760px) 100vw, (max-width: 1920px) 48vw, 920px"} />
                  <div className="guide-object-copy">
                    <h2>{direction.name}</h2>
                    {direction.description && <p>{direction.description}</p>}
                    <div className="guide-divider" aria-hidden="true" />
                    <ul className="partners-list">
                      {direction.partners.map((partner) => <PartnerEntry key={partner.id} partner={partner} />)}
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
