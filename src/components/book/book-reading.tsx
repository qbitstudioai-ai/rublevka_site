import { MediaFrame } from "../ui/media-frame";
import { ChapterLinks, ManifestoIllustration, type BookChapter } from "./chapter-content";
import { ManifestoText } from "./manifesto-text";

export function BookReading({ chapters }: { chapters: readonly BookChapter[] }) {
  return (
    <noscript>
      {/* Hide the interactive book before exposing the reading heading. */}
      <style>{".library[data-entry] { display: none; }"}</style>
      <main className="book-reading" aria-label="Сказочная книга Рублевки">
        {chapters.map((chapter, index) => {
          const Title = index === 0 ? "h1" : "h2";
          return (
            <section id={chapter.id} key={chapter.id} aria-labelledby={chapter.id + "-reading-title"}>
              <Title id={chapter.id + "-reading-title"}>{chapter.title}</Title>
              {index === 0 && (
                <nav aria-label="Оглавление">
                  <ol>
                    {chapters.map(({ id, label }) => <li key={id}><a href={"#" + id}>{label}</a></li>)}
                  </ol>
                </nav>
              )}
              {chapter.layout === "manifesto" ? (
                <>
                  <ManifestoText chapter={chapter} />
                  <ManifestoIllustration chapter={chapter} />
                </>
              ) : (
                <>
                  {chapter.text && <p>{chapter.text}</p>}
                  <ChapterLinks chapter={chapter} />
                  {chapter.image && <MediaFrame asset={chapter.image} sizes="(max-width: 760px) 90vw, 42rem" />}
                  {chapter.image && chapter.caption && <p>{chapter.caption}</p>}
                </>
              )}
            </section>
          );
        })}
      </main>
    </noscript>
  );
}
