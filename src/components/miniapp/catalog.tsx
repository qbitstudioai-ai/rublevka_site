import Image from "next/image";
import Link from "next/link";
import { bookingHref, publicNavigation } from "@/content/public-nav";
import { miniAppHref } from "@/content/miniapp";
import { catalogAsset, catalogFor, publicContent } from "@/server/cms/public";
import { events } from "@/server/assistant/knowledge";
import { MediaFrame } from "@/components/ui/media-frame";
import { privacyLinks } from "../../../events-original/lib/shared/privacy-links";

export async function MiniAppHome() {
  const [book, media] = await Promise.all([publicContent("book"), publicContent("media")]);
  const first = book.chapters.find((chapter) => chapter.layout === "opening");
  const opening = first?.layout === "opening" ? first : undefined;
  return (
    <main className="mini-home">
      <header className="mini-cover">
        {opening?.photo && <MediaFrame asset={catalogAsset(catalogFor(media.items), opening.photo)} sizes="(max-width: 720px) 100vw, 720px" eager />}
        <div>
          <h1>{opening?.title ?? book.title}</h1>
          {opening?.text && <p>{opening.text}</p>}
          <Link className="mini-primary" href={miniAppHref(bookingHref)}>Выбрать даты</Link>
        </div>
      </header>
      <nav className="mini-directory" aria-label="Разделы комплекса">
        {publicNavigation.filter(({ id }) => id !== "karta" && id !== "meropriyatiya").map(({ id, href, label }) => (
          <Link key={id} href={miniAppHref(href)} prefetch={false}>{label}<span aria-hidden="true">→</span></Link>
        ))}
      </nav>
      <footer className="mini-legal-links">
        {privacyLinks.map(({ href, label }) => <Link key={href} href={miniAppHref(href)}>{label}</Link>)}
      </footer>
    </main>
  );
}

export async function MiniAppEvents() {
  const result = await events().catch(() => null);
  const time = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "UTC" });
  return (
    <main className="mini-content">
      <h1>Афиша</h1>
      {!result?.items ? <p>Откройте афишу, чтобы проверить ближайшие мероприятия.</p> :
        result.items.length === 0 ? <p>Сейчас нет ближайших мероприятий.</p> : (
          <ul className="mini-events">
            {result.items.map((item) => (
              <li key={item.id}>
                {item.photo && <Image src={new URL(item.photo).pathname} alt="" width={560} height={280} unoptimized />}
                <time dateTime={item.startsOn}>{time.format(new Date(item.startsOn))}</time>
                <h2>{item.title}</h2>
                <p>{item.description}</p>
                <a className="mini-primary" href={"/meropriyatiya/event/" + encodeURIComponent(item.slug)} target="_blank" rel="noopener noreferrer">Подробнее и регистрация</a>
              </li>
            ))}
          </ul>
        )}
      <a className="mini-primary" href="/meropriyatiya" target="_blank" rel="noopener noreferrer">Открыть афишу</a>
    </main>
  );
}
