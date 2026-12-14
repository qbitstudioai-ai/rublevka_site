import Link from "next/link";
import { formatRub } from "../lib/money";
import type { EventCardView } from "../lib/types";
import { EventMedia } from "./EventMedia";

type Props = {
  event: EventCardView;
  eventBase?: string;
  actionLabel?: string;
  scroll?: boolean;
};

/**
 * Мероприятие в списке на главной. Нажатие в любом месте карточки ведёт на анкету:
 * ссылка «Зарегистрироваться» растянута на всю карточку через ::after.
 */
export function EventCard({ event, eventBase = "/event", actionLabel = "Зарегистрироваться", scroll }: Props) {
  const hasPhoto = Boolean(event.heroImage || event.heroGallery?.length);
  const poster = hasPhoto && event.heroFit === "contain";
  return (
    <article className={`event-card${hasPhoto ? "" : " no-photo"}${poster ? " has-poster" : ""}`} data-testid="event-card">
      {hasPhoto && <EventMedia cover={event.heroImage} gallery={event.heroGallery} fit={event.heroFit} title={event.title} />}
      <div className="event-card-body">
        <div className="event-card-head">
          <time className="event-leaf" dateTime={event.isoDate}>
            <span className="event-leaf-day">{event.day}</span>
            <span className="event-leaf-month">{event.month}</span>
          </time>
          <div className="event-card-heading">
            <p className="event-card-when">
              {event.soonLabel && <span className="event-soon">{event.soonLabel}</span>}
              {/* Запятая остаётся у дня недели при переносе, а не висит в начале строки. */}
              <span className="event-weekday">{event.weekday},</span>
              <span>{event.timeLabel}</span>
            </p>
            <h2>{event.title}</h2>
          </div>
        </div>
        {event.description && <p className="event-card-lead">{event.description}</p>}
        {event.locationLabel && <p className="event-card-place">{event.locationLabel}</p>}
        {event.priceKopecks ? <p className="event-card-price">Участие — {formatRub(event.priceKopecks)}</p> : null}
        <Link className="button-primary event-card-cta" href={`${eventBase}/${event.slug}`} scroll={scroll} aria-label={`${actionLabel}: ${event.title}`}>
          {actionLabel}
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
