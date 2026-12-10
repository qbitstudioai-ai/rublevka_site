import Link from "next/link";
import type { ReactNode } from "react";
import { getGuideBanner, getGuideDescription } from "@/content/guide-banner";
import { siteDefaults } from "@/server/cms/defaults";
import { isPublishedAccommodation, type SiteData } from "@/server/cms/model";
import {
  catalogAsset,
  type MediaCatalog,
  type contactLinks,
} from "@/server/cms/public";
type Page = SiteData[SectionId];
type GuideItem = Page["items"][number];
type Contact = ReturnType<typeof contactLinks>;
import { guideObjectHref, isObjectGuideSection, type SectionId } from "@/content/sections";
import { guestRulesHref, guestRulesTitle, hasGuestRules } from "@/content/guest-rules";
import { mediaCatalog } from "@/content/media";
import { miniAppHref } from "@/content/miniapp";
import { accommodationHref } from "@/content/stay-request";
import {
  bookingHref,
  publicNavigation,
  type PublicNavigationId,
} from "@/content/public-nav";
import { partnersPath, partnersTitle } from "@/server/cms/partners";
import { MediaFrame } from "../ui/media-frame";
import { BookReturn } from "./book-return";
import { PhotoGallery } from "./gallery";
import { accommodationSummary } from "./accommodation-facts";
import { blogPath, blogTitle } from "@/content/blog";
import { GroveFooter } from "../../../events-original/components/GroveFooter";

type GuideLocation = PublicNavigationId;

function SectionLinks({ current }: { current?: GuideLocation }) {
  return (
    <>
      {publicNavigation.map((item) =>
        item.id === "meropriyatiya" ? (
          <a key={item.id} href={item.href}>{item.label}</a>
        ) : (
          <Link
            key={item.id}
            href={item.href}
            aria-current={item.id === current ? "page" : undefined}
            prefetch={item.id === "karta" ? false : undefined}
          >
            {item.label}
          </Link>
        ),
      )}
    </>
  );
}
export function GuideHeader({ id }: { id?: GuideLocation }) {
  return (
    <header className="guide-bar">
      <div className="guide-bar-inner">
        <Link className="guide-brand" href="/" aria-label="Рублевка — главная">
          Рублевка
        </Link>
        <nav className="wide-nav" aria-label="Разделы комплекса">
          <SectionLinks current={id} />
        </nav>
        <Link href={bookingHref} className="guide-date">
          Выбрать даты
        </Link>
        <details className="small-nav">
          <summary>
            <span>Меню</span>
            <span className="guide-menu-icon" aria-hidden="true" />
          </summary>
          <nav aria-label="Разделы комплекса">
            <Link className="small-nav-date" href={bookingHref}>Выбрать даты проживания</Link>
            <SectionLinks current={id} />
          </nav>
        </details>
      </div>
    </header>
  );
}
export function GuestAction({
  action,
  contact,
  mini,
}: {
  action: Page["action"];
  contact: Contact;
  mini: boolean;
}) {
  const choices = {
    stay: ["/bronirovanie", "Выбрать даты"],
    enquire: [contact.tel, "Позвонить администратору"],
    map: [contact.mapHref, "Открыть в Яндекс Картах"],
    photos: ["#guide-details", "Смотреть фотографии"],
  } as const;
  const [href, label] = choices[action];
  if (mini && action === "stay") return <Link className="guide-action" href={miniAppHref(href)}>{label} ↗</Link>;
  if (mini && action === "map") return <Link className="guide-action" href={miniAppHref("/karta")}>Карта территории</Link>;
  return (
    <a className="guide-action" href={href}>
      {label} <span aria-hidden="true">↗</span>
    </a>
  );
}
export function GuidePageHeading({
  page,
  catalog,
  lodging,
  banner,
  intro,
  displayTitle,
  children,
  actions,
}: {
  page: Pick<Page, "photo" | "heading" | "caption">;
  catalog: MediaCatalog;
  lodging: boolean;
  banner: ReturnType<typeof getGuideBanner>;
  intro: string;
  displayTitle?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const photo = catalogAsset(catalog, page.photo);
  const defaultHouse = mediaCatalog["house-oaks"];
  const defaultLodgingCrop =
    lodging && photo.src === defaultHouse.src && photo.focalPoint === defaultHouse.focalPoint;
  const heroClass = banner ? "guide-hero--standard guide-hero--section" : lodging ? "guide-hero--standard" : "";

  return (
    <div className={`guide-hero ${heroClass}`.trim()}>
      <div className="guide-heading">
        {children}
        <h1 aria-label={displayTitle ? banner?.heading ?? page.heading : undefined}>
          {displayTitle ?? banner?.heading ?? page.heading}
        </h1>
        <p>{banner?.subtitle ?? intro}</p>
        {actions}
      </div>
      <div className="guide-plate">
        <MediaFrame
          asset={photo}
          className={defaultLodgingCrop ? "lodging-default-crop" : undefined}
          sizes={
            lodging
              ? "(max-width: 760px) 100vw, 73vw"
              : banner ? "100vw" : "(max-width: 760px) 94vw, 100vw"
          }
          eager
          fetchPriority="high"
        />
        {!banner && <p className={lodging ? "visually-hidden" : undefined}>{page.caption}</p>}
      </div>
    </div>
  );
}
function ObjectCard({
  section,
  item,
  catalog,
  lodging,
  mini,
}: {
  section: SectionId;
  item: GuideItem;
  catalog: MediaCatalog;
  lodging: boolean;
  mini: boolean;
}) {
  const booking = `/bronirovanie?room=${item.room}`;
  const summary = lodging ? accommodationSummary(item) : undefined;
  const details = isObjectGuideSection(section)
    ? guideObjectHref(section, item.id)
    : item.room && accommodationHref(item.room);
  return (
    <article id={lodging ? item.id : undefined} className="guide-object" data-photo={Boolean(item.photo)}>
      {item.photo && (
        <MediaFrame
          asset={catalogAsset(catalog, item.photo)}
          sizes={
            lodging
              ? "(max-width: 760px) 92vw, (width < 1000px) 48vw, 28vw"
              : "(max-width: 760px) 92vw, (max-width: 1000px) 45vw, 27vw"
          }
        />
      )}
      <div className="guide-object-copy">
        <h3>{item.name}</h3>
        {!lodging && item.detail && (
          <dl className="guide-facts">
            <dt className="visually-hidden">Характеристика объекта</dt>
            <dd>{item.detail}</dd>
          </dl>
        )}
        {!lodging && <p>{item.description}</p>}
        {summary && <p className="lodging-card-summary">{summary}</p>}
        {details && (
          <div className={lodging ? "lodging-card-actions" : undefined}>
            <Link className={lodging ? "guide-action lodging-more" : "guide-action"}
              href={mini ? miniAppHref(details) : details}
              aria-label={`Подробнее: ${item.name}`}>
              Подробнее
            </Link>
            {lodging && <Link className="guide-action" href={mini ? miniAppHref(booking) : booking}
              aria-label={`Выбрать даты: ${item.name}`}>
              Выбрать даты
            </Link>}
          </div>
        )}
      </div>
    </article>
  );
}
function ContactDetails({ contact, mini }: { contact: Contact; mini: boolean }) {
  return (
    <dl className="contacts-list">
      <dt>Телефон</dt>
      <dd>
        <a href={contact.tel}>{contact.phone}</a>
      </dd>
      <dt>Электронная почта</dt>
      <dd>
        <a href={`mailto:${contact.email}`}>{contact.email}</a>
      </dd>
      <dt>Проживание</dt>
      <dd>
        <Link href={mini ? miniAppHref(bookingHref) : bookingHref}>Выбрать даты поездки</Link>
      </dd>
      {contact.socials.length > 0 && (
        <>
          <dt>Социальные сети</dt>
          <dd>
            {contact.socials.map((link) => (
              <div key={link.url}>
                <a href={link.url}>{link.name}</a>
              </div>
            ))}
          </dd>
        </>
      )}
      <dt>Для навигатора</dt>
      <dd>
        <a href={contact.mapHref}>
          {contact.latitude}, {contact.longitude}
        </a>
      </dd>
    </dl>
  );
}
export function GuideFooter({ contact }: { contact?: Contact }) {
  return <GroveFooter contact={contact} bookReturn={<BookReturn />} staff
    extraNavigation={<><Link href={partnersPath}>{partnersTitle}</Link><Link href={blogPath}>{blogTitle}</Link></>} />;
}
export function GuestGuide({
  id,
  page,
  contact,
  catalog,
  mini = false,
}: {
  id: SectionId;
  page: Page;
  contact: Contact;
  catalog: MediaCatalog;
  mini?: boolean;
}) {
  const lodging = id === "prozhivanie";
  const banner = mini ? undefined : getGuideBanner(id, page.banner);
  const intro = page.action === "map" && page.intro === siteDefaults.kontakty.intro
    ? contact.address + "." : page.intro;
  const description = banner && getGuideDescription(banner, page.heading, intro, page.body);
  const actions = !lodging && <>
    <GuestAction action={page.action} contact={contact} mini={mini} />
    {id === "kontakty" && hasGuestRules(contact.guestInformation) && (
      <Link className="guest-rules-link" href={mini ? miniAppHref(guestRulesHref) : guestRulesHref}>
        {guestRulesTitle + " →"}
      </Link>
    )}
  </>;
  const items = page.items.filter((item) => lodging ? isPublishedAccommodation(item) : item.visible);
  const describedStays = lodging ? items.filter(({ detail, description }) => detail || description) : [];

  return (
    <div className={`guest-guide guide-${id}${!mini ? " storybook" : ""}`} data-section={id}>
      <a className="guide-skip" href="#guest-content">
        К содержанию
      </a>
      {!mini && <GuideHeader id={id} />}
      <main className="guide-body" id="guest-content">
        <GuidePageHeading page={page} catalog={catalog} lodging={lodging} intro={intro} banner={banner} actions={!banner && actions}>
          {!banner && !lodging && !mini && <BookReturn />}
        </GuidePageHeading>
        {(banner || lodging) && <div className="guide-divider" aria-hidden="true" />}
        {description ? (
          <div className="guide-editorial guide-section-intro">
            <div className="guide-section-copy">
              {description.heading && <h2>{description.heading}</h2>}
              {description.paragraphs.map((text) => <p key={text}>{text}</p>)}
              <p className="guide-section-caption">{page.caption}</p>
              <div className="guide-section-actions">{actions}<BookReturn /></div>
            </div>
          </div>
        ) : !lodging && page.body && <p className="guide-editorial">{page.body}</p>}
        <section
          className={banner || lodging ? "guide-details guide-details--after-divider" : "guide-details"}
          id="guide-details"
          aria-labelledby="detail-title"
        >
          <h2 id="detail-title" className={lodging ? "visually-hidden" : undefined}>{page.section}</h2>
          {page.gallery ? (
            <PhotoGallery
              photos={page.gallery.map((id) => catalogAsset(catalog, id))}
            />
          ) : id === "kontakty" ? (
            <ContactDetails contact={contact} mini={mini} />
          ) : (
            <div className="guide-objects">
              {items.map((item) => (
                <ObjectCard key={item.id} section={id} item={item} catalog={catalog} lodging={lodging} mini={mini} />
              ))}
            </div>
          )}
        </section>
        {describedStays.length > 0 && (
          <details className="lodging-facts">
            <summary>Подробнее о вариантах размещения</summary>
            <dl>
              {describedStays.map((item) => (
                <div key={item.id}>
                  <dt>{item.name}</dt>
                  <dd>{item.detail && <strong>{item.detail}. </strong>}{item.description}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        {lodging && page.body && <p className="guide-editorial">{page.body}</p>}
      </main>
      {!mini && <GuideFooter contact={contact} />}
    </div>
  );
}
