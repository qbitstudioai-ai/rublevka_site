import Image from "next/image";
import Link from "next/link";
import type { ManifestoChapter } from "@/content/home";
import type { MediaAsset } from "@/content/media";
import type { CmsPhotoChapter } from "@/server/cms/model";

export type BookChapter = (CmsPhotoChapter & { image?: MediaAsset }) | ManifestoChapter;

export function ChapterLinks({ chapter, onNavigate }: { chapter: BookChapter; onNavigate?: () => void }) {
  const NavigationLink = onNavigate ? Link : "a";
  if (chapter.layout === "opening") {
    return (
      <NavigationLink className="seal book-dates" href="/bronirovanie" onClick={onNavigate}>
        <span>Выбрать даты проживания</span>
      </NavigationLink>
    );
  }
  if (chapter.layout === "events") {
    // The calendar is served by the mounted events application.
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    return <a className="seal book-events" href="/meropriyatiya" onClick={onNavigate}>Календарь</a>;
  }
  if (chapter.layout !== "index" || !chapter.entries) return null;
  return (
    <ul className="contents">
      {chapter.entries.map((entry) => (
        <li key={entry.section}>
          <NavigationLink href={"/" + entry.section} onClick={onNavigate}>
            {entry.title}
            <span aria-hidden="true">→</span>
          </NavigationLink>
        </li>
      ))}
    </ul>
  );
}

export function ManifestoIllustration({ chapter, eager = false }: { chapter: ManifestoChapter; eager?: boolean }) {
  return (
    <figure className="manifesto-engraving">
      <Image
        src="/art/book/ancient-oak.webp"
        alt="Гравюра векового дуба с раскидистой кроной и могучими корнями"
        width={1150}
        height={1150}
        sizes="(max-width: 640px) 80vw, 36vw"
        loading={eager ? "eager" : "lazy"}
      />
      <span className="rule" aria-hidden="true" />
      <blockquote>{chapter.quote}</blockquote>
    </figure>
  );
}
