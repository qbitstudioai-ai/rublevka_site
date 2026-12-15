import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CommunitySection } from "@/components/CommunitySection";
import { RegistrationExperience } from "@/components/RegistrationExperience";
import { PublicSiteHeader } from "@/components/PublicSiteHeader";
import { GroveFooter } from "@/components/GroveFooter";
import { isRegistrationClosed } from "@/lib/format";
import { getDb } from "@/lib/server/db";
import { getPublicActivities, getPublicSettings, toEventView } from "@/lib/server/public-data";
import { getPublishedEventBySlug } from "@/lib/server/repo/events";
import { SLUG_PATTERN } from "@/lib/slug";
import { eventCanonicalPath } from "@/lib/shared/events-index";
import { eventsIndexing } from "@/lib/shared/site-indexing";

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
  return {
    title: isRegistrationClosed(event) ? `Регистрация закрыта — ${event.title}` : `Регистрация участников — ${event.title}`,
    description: event.short_description || "Анкета регистрации участников мероприятия загородного комплекса «Рублёвка».",
    alternates: { canonical: new URL(eventCanonicalPath(event.slug), origin).href },
    robots: { index: enabled, follow: enabled },
  };
}

export default async function EventPage({ params }: PageProps) {
  const event = await loadEvent((await params).slug);
  if (!event) notFound();

  const db = getDb();
  // Прошедшее мероприятие остаётся доступным по ссылке, но вместо анкеты — «Регистрация закрыта».
  const closed = isRegistrationClosed(event);
  const activities = closed ? [] : getPublicActivities(db, event.id);
  const { community } = getPublicSettings(db);

  return (
    <div className="public-site-shell">
      <PublicSiteHeader />
      <main>
        <RegistrationExperience event={toEventView(event)} activities={activities} closed={closed} registerAction={registerParticipant} />
        <CommunitySection community={community} />
      </main>
      <GroveFooter />
    </div>
  );
}
