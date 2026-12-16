"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ManifestoChapter } from "@/content/home";
import { ManifestoText } from "./manifesto-text";

export function ManifestoReading({ chapter, numeral, active, primaryHeading }: {
  chapter: ManifestoChapter;
  numeral: string;
  active: boolean;
  primaryHeading: boolean;
}) {
  const reading = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [count, setCount] = useState(1);

  useEffect(() => {
    const columns = reading.current;
    if (!active || !columns) return;
    let mounted = true;
    function measure() {
      if (!mounted || !columns?.clientWidth) return;
      const pages = Math.max(1, Math.round(columns.scrollWidth / columns.clientWidth));
      setCount(pages);
      setPage((current) => Math.min(current, pages - 1));
    }
    const observer = new ResizeObserver(measure);
    observer.observe(columns);
    void document.fonts.ready.then(measure);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [active, chapter]);

  const Title = primaryHeading ? "h1" : "h2";
  return (
    <div className="manifesto-copy" lang="ru">
      <div className="manifesto-window">
        <div className="manifesto-pages" ref={reading}
          style={{ "--manifesto-page-offset": `${-page * 100}%` } as CSSProperties}>
          <span className="numeral" aria-hidden="true">{numeral}</span>
          <Title id={chapter.id + "-title"} data-title tabIndex={-1}>{chapter.title}</Title>
          <span className="rule" aria-hidden="true" />
          <ManifestoText chapter={chapter} />
        </div>
      </div>
      <nav className="manifesto-pagination" aria-label="Части главы" hidden={count === 1}>
        <button type="button" aria-label="Предыдущая часть главы" aria-disabled={page === 0}
          onClick={() => setPage((current) => Math.max(0, current - 1))}>←</button>
        <span aria-live="polite">Часть {page + 1} из {count}</span>
        <button type="button" aria-label="Следующая часть главы" aria-disabled={page + 1 >= count}
          onClick={() => setPage((current) => Math.min(current + 1, count - 1))}>→</button>
      </nav>
    </div>
  );
}
