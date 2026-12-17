import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CommunitySection } from "@/components/CommunitySection";
import { RegistrationExperience } from "@/components/RegistrationExperience";
import { PublicSiteHeader } from "@/components/PublicSiteHeader";
import { GroveFooter } from "@/components/GroveFooter";
import { isPastEvent } from "@/lib/format";
import { getDb } from "@/lib/server/db";
import { getPublicActivities, getPublicSettings, sizeEventImages, toEventView } from "@/lib/server/public-data";
import { getPublishedEventBySlug } from "@/lib/server/repo/events";
import { SLUG_PATTERN } from "@/lib/slug";
import { eventCanonicalPath } from "@/lib/shared/events-index";
import { eventsIndexing } from "@/lib/shared/site-indexing";
import { eventSearchMetadata } from "@/lib/server/event-search";
import { eventShareImage, publishedEventSchema } from "@/lib/server/event-schema";
import { sharingMetadata, webPage } from "@/lib/shared/published-metadata";
import { JsonLd } from "@/components/JsonLd";

import { registerParticipant } from "./actions";

type PageProps = {
  params: Promise<{ slug: string }>;
};

/** Опубликованное мероприятие или null: черновики и архив публично не показываются. */
const loadEvent = cache(async (slug: string) => {
  await connection();
  if (!SLUG_PATTERN.test(slug)) return null;
  return getPublishedEventBySlug(getDb(), slug);
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const event = await loadEvent((await params).slug);
  if (!event) notFound();
  const { enabled, origin } = eventsIndexing();
  return sharingMetadata({
    ...eventSearchMetadata(event, { title: event.title, description: event.short_description || event.long_description }),
    alternates: { canonical: new URL(eventCanonicalPath(event.slug), origin).href },
    robots: { index: enabled && event.seo_indexable === 1, follow: enabled },
  }, origin, await eventShareImage(event.hero_image, event.title));
}

export default async function EventPage({ params }: PageProps) {
  const event = await loadEvent((await params).slug);
  if (!event) notFound();

  const db = getDb();
  // Прошедшее мероприятие остаётся доступным по ссылке, но вместо анкеты — «Регистрация закрыта».
  const closed = isPastEvent(event.event_date);
  const activities = closed ? [] : getPublicActivities(db, event.id);
  const { community } = getPublicSettings(db);
  const { enabled, origin } = eventsIndexing();
  const path = eventCanonicalPath(event.slug);
  const [view, photo] = await Promise.all([
    sizeEventImages(toEventView(event), event),
    enabled && event.seo_indexable === 1 ? eventShareImage(event.hero_image, event.title) : undefined,
  ]);
  const schema = photo ? publishedEventSchema(event, origin, new URL(path, origin).href, photo) : undefined;

  return (
    <div className="public-site-shell">
      <PublicSiteHeader />
      <main>
        <RegistrationExperience event={view} activities={activities} closed={closed} registerAction={registerParticipant} />
        <CommunitySection community={community} />
      </main>
      <GroveFooter />
      {schema && <JsonLd nodes={[
        { ...webPage(origin, path, "WebPage", event.title, schema.description), mainEntity: { "@id": schema["@id"] } },
        schema,
      ]} />}
    </div>
  );
}
