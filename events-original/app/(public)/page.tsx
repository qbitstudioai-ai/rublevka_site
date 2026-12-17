import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { connection } from "next/server";
import { CommunitySection } from "@/components/CommunitySection";
import { EventCard } from "@/components/EventCard";
import { PublicSiteHeader } from "@/components/PublicSiteHeader";
import { GroveFooter } from "@/components/GroveFooter";
import { BRAND_LOGO, MAIN_SITE_URL } from "@/lib/brand";
import { todayIso } from "@/lib/format";
import { getDb } from "@/lib/server/db";
import { getPublicSettings, sizeEventImages, toEventCardView } from "@/lib/server/public-data";
import { listUpcomingPublishedEvents } from "@/lib/server/repo/events";
import { eventsPath } from "@/lib/shared/events-index";
import { eventsIndexing } from "@/lib/shared/site-indexing";
import { agendaSearchFallback, eventSearchMetadata } from "@/lib/server/event-search";
import { getSettings } from "@/lib/server/repo/settings";
import { sharingMetadata, webPage } from "@/lib/shared/published-metadata";
import { JsonLd } from "@/components/JsonLd";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { enabled, origin } = eventsIndexing();
  const settings = getSettings(getDb());
  return sharingMetadata({
    ...eventSearchMetadata(settings, agendaSearchFallback),
    alternates: { canonical: new URL(eventsPath, origin).href },
    robots: { index: enabled && settings.seo_indexable === 1, follow: enabled },
  }, origin, undefined);
}

/**
 * Главная — список мероприятий с открытой регистрацией.
 * Список читается из БД при каждом запросе (connection()), поэтому мероприятие,
 * опубликованное, архивированное или удалённое в админпанели, сразу появляется или исчезает.
 */
export default async function Home() {
  await connection();
  const db = getDb();
  const today = todayIso();
  const events = await Promise.all(listUpcomingPublishedEvents(db, today)
    .map((event) => sizeEventImages(toEventCardView(event, today), event)));
  const { community } = getPublicSettings(db);
  const { enabled, origin } = eventsIndexing();
  const indexable = enabled && getSettings(db).seo_indexable === 1;

  return (
    <div className="public-site-shell">
      <PublicSiteHeader />
      <main>
        <header className="events-hero" aria-labelledby="events-title">
          <div className="events-hero-inner">
            <div className="events-hero-top">
              <a className="events-logo-link" href={MAIN_SITE_URL}>
                <Image className="events-logo" src={BRAND_LOGO.src} alt={`${BRAND_LOGO.alt} — основной сайт`}
                  width={360} height={303} sizes="(max-width: 760px) 60px, 92px" loading="eager" />
              </a>
              {/* Вход защищён паролем: без сессии /admin ведёт на страницу входа. */}
              <Link className="admin-link" href="/admin" prefetch={false}>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="currentColor" strokeWidth="2" />
                </svg>
                Админпанель
              </Link>
            </div>
            <div className="event-heading-group">
              <span className="hero-kicker">Регистрация участников</span>
              <h1 className="hero-title" id="events-title">Ближайшие мероприятия</h1>
            </div>
            {events.length > 0 && (
              <p className="hero-lead">Выберите мероприятие — на его странице можно зарегистрироваться и добавить активности к своему дню.</p>
            )}
          </div>
        </header>

        <section className="events-section section-shell" aria-label="Мероприятия с открытой регистрацией">
          {events.length > 0 ? (
            <ul className="events-list">
              {events.map((event) => (
                <li key={event.id}>
                  <EventCard event={event} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="events-empty">
              <h2>Сейчас нет открытых регистраций</h2>
              <p>Новые мероприятия появятся на этой странице, как только организаторы их опубликуют.</p>
              <a className="button-secondary" href={MAIN_SITE_URL}>
                На сайт комплекса
              </a>
            </div>
          )}
        </section>

        <CommunitySection community={community} />
      </main>
      <GroveFooter />
      {indexable && <JsonLd nodes={[
        webPage(origin, eventsPath, "CollectionPage", agendaSearchFallback.title, agendaSearchFallback.description),
      ]} />}
    </div>
  );
}
