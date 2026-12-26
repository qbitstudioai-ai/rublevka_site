import type { CmsMedia, SiteData, SiteKey } from "@/server/cms/model";
import { sections, type SectionId } from "@/content/sections";
import { getGuideBanner, getGuideDescription } from "@/content/guide-banner";
import { emptyPartnersText, visibleDirections } from "@/server/cms/partners";
import { Photo } from "./fields";
import { ManifestoText } from "../book/manifesto-text";
import { accommodationFacts } from "../guide/accommodation-facts";
import { extraServicePrice, extraServicesKey, extraServicesTitle } from "@/content/extra-services";

export function ContentPreview({
  document, data, media, seoOnly,
}: {
  document: SiteKey;
  data: SiteData[SiteKey];
  media: CmsMedia[];
  seoOnly: boolean;
}) {
  const photo = (id?: string) => {
    const asset = media.find((item) => item.id === id);
    return asset && <Photo asset={asset} small />;
  };
  if (document === "media") return null;
  if (document === extraServicesKey) {
    const value = data as SiteData[typeof extraServicesKey];
    return <section className="sa-panel sa-preview sa-stack">
      <h2>{extraServicesTitle}</h2>
      {photo(value.photo)}
      {value.categories.filter(({ visible }) => visible).map((category) => (
        <article className="sa-panel sa-stack" key={category.id}>
          <h3>{category.name || "Новая тематика"}</h3>
          {photo(category.photo)}
          {category.services.filter(({ visible }) => visible).map((service) => (
            <div className="sa-stack" key={service.id}>
              <h4>{service.name || "Новая услуга"}</h4>
              {photo(service.gallery[0])}
              <p>{service.price && extraServicePrice(service.price)} {service.priceNote}</p>
              <p>{service.description}</p>
            </div>
          ))}
        </article>
      ))}
    </section>;
  }
  if (document === "contacts") {
    const value = data as SiteData["contacts"];
    return (
      <section className="sa-panel sa-preview">
        <h2>Контакты на сайте</h2>
        <p>{value.phone}</p>
        <p>{value.email}</p>
        <p>{value.address}</p>
        <p>{value.latitude}, {value.longitude}</p>
        {value.socials.map((link, index) => <p key={index}>{link.name} <small>{link.url}</small></p>)}
      </section>
    );
  }
  if (seoOnly) {
    const value = data as SiteData["book"] | SiteData[SectionId] | SiteData["partnery"];
    return (
      <section className="sa-panel sa-preview">
        <h2>Предпросмотр сниппета</h2>
        <small>{document === "book" ? "/" : `/${document}`}</small>
        <h3>{value.title}</h3>
        <p>{value.description}</p>
      </section>
    );
  }
  if (document === "book") {
    const { chapters } = data as SiteData["book"];
    return (
      <section className="sa-panel sa-preview">
        <h2>Предпросмотр глав</h2>
        {chapters.map((chapter) => (
          <article key={chapter.id} className="sa-panel">
            <h3>{chapter.title}</h3>
            {chapter.layout === "manifesto" ? (
              <>
                <ManifestoText chapter={chapter} />
                <blockquote>{chapter.quote}</blockquote>
              </>
            ) : (
              <>
                {chapter.text && <p>{chapter.text}</p>}
                {chapter.photo ? photo(chapter.photo) : chapter.layout === "events" ? (
                  <div className="sa-media-card" aria-label="Фотография пока не выбрана">
                    <span className="sa-hint">Фотография пока не выбрана</span>
                  </div>
                ) : null}
                {chapter.caption && chapter.photo && <p>{chapter.caption}</p>}
                {chapter.layout === "index" && chapter.entries?.map((entry, index) => (
                  <p key={index}>{entry.title} → {sections[entry.section]}</p>
                ))}
              </>
            )}
          </article>
        ))}
      </section>
    );
  }
  if (document === "blog") {
    const value = data as SiteData["blog"];
    return <section className="sa-panel sa-preview sa-stack">
      <h2>Предпросмотр страницы</h2>
      {photo(value.photo)}
      <h3>{value.heading}</h3>
      <p>{value.subtitle}</p>
      <p>{value.intro}</p>
      <p>{value.empty}</p>
      <p>{value.signature}</p>
    </section>;
  }
  if (document === "partnery") {
    const value = data as SiteData["partnery"];
    const directions = visibleDirections(value);
    return (
      <section className="sa-panel sa-preview sa-stack">
        <h2>Предпросмотр страницы</h2>
        {photo(value.photo)}
        <h3>{value.heading}</h3>
        <p>{value.subtitle}</p>
        <p>{value.intro}</p>
        {!directions.length && <p>{emptyPartnersText}</p>}
        {directions.map((direction) => (
          <article className="sa-panel sa-stack" key={direction.id}>
            <h4>{direction.name}</h4>
            {direction.description && <p>{direction.description}</p>}
            {direction.partners.map((partner) => (
              <div className="sa-stack" key={partner.id}>
                <strong>{partner.name}</strong>
                {partner.description && <p>{partner.description}</p>}
                {partner.phone && <p>Телефон: {partner.phone}</p>}
                {partner.contact && <p>Контакт: {partner.contact}</p>}
                {partner.website && <p>Адрес сайта: {partner.website}</p>}
                {!!partner.gallery?.length && <div className="sa-gallery">
                  {partner.gallery.map((id) => <div key={id}>{photo(id)}</div>)}
                </div>}
              </div>
            ))}
          </article>
        ))}
      </section>
    );
  }
  const value = data as SiteData[SectionId];
  const banner = getGuideBanner(document, value.banner);
  const description = banner && getGuideDescription(banner, value.heading, value.intro, value.body);
  return (
    <section className="sa-panel sa-preview">
      <h2>Предпросмотр страницы</h2>
      <article className="sa-stack">
        <h3>{banner?.heading ?? value.heading}</h3>
        {banner && <p>{banner.subtitle}</p>}
        {description?.heading && <h4>{description.heading}</h4>}
        {description
          ? description.paragraphs.map((text) => <p key={text}>{text}</p>)
          : <><p>{value.intro}</p>{value.body && <p>{value.body}</p>}</>}
        {photo(value.photo)}
        <p>{value.caption}</p>
        {value.items.filter((item) => item.visible || item.room === "dom-banya").map((item) => (
          <article className="sa-panel" key={item.id}>
            <h3>{item.name}</h3>
            {!item.visible && <p className="sa-hint">Карточка скрыта от гостей</p>}
            {item.detail && <p>{item.detail}</p>}
            <p>{item.description}</p>
            {photo(item.photo)}
            {item.publicDescription && <p>{item.publicDescription}</p>}
            {item.room === "dom-banya" && <>
              {accommodationFacts(item).map(({ label, value }) => <p key={label}>{label} — {value}</p>)}
              {item.lodging?.amenities && <p>{item.lodging.amenities}</p>}
              {item.lodging?.restrictions && <p>{item.lodging.restrictions}</p>}
            </>}
            {!!item.gallery?.length && <div className="sa-gallery">
              {item.gallery.map((id) => <div key={id}>{photo(id)}</div>)}
            </div>}
          </article>
        ))}
        {value.gallery?.map((id) => <div key={id}>{photo(id)}</div>)}
      </article>
    </section>
  );
}
