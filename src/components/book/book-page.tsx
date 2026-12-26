import { MediaFrame } from "../ui/media-frame";
import type { CSSProperties } from "react";
import { rememberChapter } from "../guide/book-return";
import { ChapterLinks, ManifestoIllustration, type BookChapter } from "./chapter-content";
import { ManifestoReading } from "./manifesto-reading";

export function roman(page: number) {
  const numerals = [
    "I",
    "II",
    "III",
    "IV",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
    "X",
  ];
  return numerals[page - 1] ?? String(page);
}

type Props = {
  chapter: BookChapter;
  index: number;
  count: number;
  active: boolean;
  departing: boolean;
  primaryHeading?: boolean;
  artworkReady?: boolean;
  select: (n: number) => void;
};
export function BookPage({
  chapter,
  index,
  count,
  active,
  departing,
  primaryHeading = false,
  artworkReady = false,
  select,
}: Props) {
  const opening = chapter.layout === "opening";
  const manifesto = chapter.layout === "manifesto";
  const Title = primaryHeading ? "h1" : "h2";
  const titleLimit = opening ? 8 : chapter.layout === "index" ? 19 : 33;
  const titleScale = Math.min(1, titleLimit / chapter.title.length);
  return (
    <section
      className={"spread " + chapter.layout}
      hidden={!active && !departing}
      data-book-page={index}
      data-active={active || undefined}
      data-departing={departing || undefined}
      inert={!active}
      aria-labelledby={chapter.id + "-title"}
    >
      <div className="leaf recto-copy">
        {manifesto ? (
          <ManifestoReading key={active || departing ? chapter.id : undefined} chapter={chapter} numeral={roman(index + 1)} active={active} primaryHeading={primaryHeading} />
        ) : (
          <>
            <div className="inscription">
              <span className="birds" aria-hidden="true" />
              {!opening && (
                <span className="numeral" aria-hidden="true">
                  {roman(index + 1)}
                </span>
              )}
              <Title
                data-title
                tabIndex={-1}
                id={chapter.id + "-title"}
                style={{ "--chapter-title-scale": titleScale } as CSSProperties}
              >
                {chapter.title}
              </Title>
              <span className="rule" aria-hidden="true" />
              {chapter.text && <p className="motto">{chapter.text}</p>}
            </div>
            <ChapterLinks chapter={chapter} onNavigate={() => rememberChapter(chapter.id)} />
          </>
        )}
        <nav className="folio-nav" aria-label="Страницы книги">
          <div className="folio-controls">
            {index > 0 && (
              <button onClick={() => select(index - 1)}>
                Назад
              </button>
            )}
            <span aria-label={`Глава ${index + 1} из ${count}`}>
              {roman(index + 1)} / {roman(count)}
            </span>
            {index + 1 < count && (
              <button onClick={() => select(index + 1)}>
                Вперед
              </button>
            )}
            {manifesto && (
              <button className="manifesto-return" onClick={() => select(0)}>
                К началу <span aria-hidden="true">↶</span>
              </button>
            )}
          </div>
        </nav>
      </div>
      <div className="leaf recto-photo">
        {manifesto ? (
          <ManifestoIllustration chapter={chapter} eager={artworkReady} />
        ) : (
          <div
            className={`carving${chapter.image ? "" : " carving-empty"}`}
            aria-hidden={chapter.image ? undefined : true}
          >
            {chapter.image ? (
              <MediaFrame
                asset={chapter.image}
                sizes="(max-width: 800px) 80vw, 42vw"
                eager={artworkReady}
              />
            ) : (
              <span className="carving-empty-paper" />
            )}
            {chapter.caption && chapter.image && (
              <span className="chapter-photo-caption">{chapter.caption}</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
