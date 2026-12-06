import { listMiniAppEvents } from "@/server/events/miniapp";
import { miniAppEventsPath } from "@/content/miniapp";
import { EventCard } from "../../../../../events-original/components/EventCard";
import "./events.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Афиша — Рублевка в Telegram" };

export default async function MiniAppEvents() {
  const events = await listMiniAppEvents().catch(() => null);
  return (
    <main className="mini-content mini-event-ui">
      <h1>Афиша</h1>
      {events === null ? <p role="status">Афиша временно недоступна. Попробуйте позже.</p> :
        events.length === 0 ? <p>Сейчас нет ближайших мероприятий.</p> : (
          <ul className="mini-event-list">
            {events.map((event) => (
              <li key={event.id}><EventCard event={event} eventBase={miniAppEventsPath + "/event"} actionLabel="Подробнее" scroll={false} /></li>
            ))}
          </ul>
        )}
    </main>
  );
}
