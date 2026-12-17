"use client";

import { useCallback, useRef, useState, useEffect, type CSSProperties } from "react";
import type { BookChapter } from "./chapter-content";
import { PublicNavigation } from "../../../events-original/components/PublicNavigation";
import { rememberChapter } from "../guide/book-return";
import { BookDialog } from "./book-dialog";
import { BookCover, type BookEntryState } from "./book-cover";
import { BookPage, roman } from "./book-page";
import { useBook } from "./use-book";
import styles from "./story-book.module.css";

function decodeArtwork(src: string, responsive?: HTMLImageElement) {
  const image = new Image();
  image.sizes = responsive?.sizes ?? "";
  image.srcset = responsive?.srcset ?? "";
  image.src = src;
  return image.decode().catch(() => undefined);
}

export function StoryBook({ chapters, mobileCover }: { chapters: readonly BookChapter[]; mobileCover?: string }) {
  const [panel, setPanel] = useState(false);
  const [entry, setEntry] = useState<BookEntryState>("closed");
  const [preparing, setPreparing] = useState(false);
  const openingRequested = useRef(false);
  const turning = useRef(false);
  const artwork = useRef(new Map<number, Promise<unknown>>());
  const paper = useRef<Promise<unknown> | undefined>(undefined);
  const closePanel = useCallback(() => setPanel(false), []);
  const { current, previous, book, select: turn } = useBook(chapters, closePanel);
  const touch = useRef<{ x: number; y: number; id: number } | null>(null);
  const bookOpen = entry === "open";

  const preparePage = useCallback((index: number) => {
    const pending = artwork.current.get(index);
    if (pending) return pending;
    const image = book.current?.querySelector<HTMLImageElement>(`[data-book-page="${index}"] img`);
    const decoded = image ? decodeArtwork(image.src, image) : Promise.resolve();
    artwork.current.set(index, decoded);
    return decoded;
  }, [book]);

  const prepareBook = useCallback(() => {
    setPreparing(true);
    if (!paper.current && book.current) {
      const style = getComputedStyle(book.current);
      const textures = ["--binding", "--folio", "--carving"].flatMap((token) => {
        const url = style.getPropertyValue(token).trim().match(/^url\(["']?(.*?)["']?\)$/)?.[1];
        return url ? [url] : [];
      });
      const decoration = style.getPropertyValue("--season-book-decoration").trim();
      const birds = decoration.match(/^url\(["']?(.*?)["']?\)$/)?.[1] ?? "/art/book/birds.webp";
      paper.current = Promise.all([...textures, birds, "/art/book/seal.webp"].map((url) => decodeArtwork(url)));
    }
    return Promise.all([paper.current, preparePage(current)]);
  }, [book, current, preparePage]);

  const openBook = useCallback(async () => {
    if (entry !== "closed" || openingRequested.current) return;
    openingRequested.current = true;
    await prepareBook();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setEntry("open");
      return;
    }
    setEntry("opening");
  }, [entry, prepareBook]);

  const select = useCallback(async (next: number) => {
    if (next === current || next < 0 || next >= chapters.length || previous !== null || turning.current) return;
    turning.current = true;
    try {
      await preparePage(next);
      turn(next);
    } finally {
      turning.current = false;
    }
  }, [chapters.length, current, preparePage, previous, turn]);

  useEffect(() => {
    if (entry === "closed") return;
    if (current + 1 < chapters.length) void preparePage(current + 1);
    if (current > 0) void preparePage(current - 1);
  }, [chapters.length, current, entry, preparePage]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !bookOpen ||
        panel ||
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest("input, textarea, select, [contenteditable=true]")
      )
        return;
      const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (delta && current + delta >= 0 && current + delta < chapters.length) {
        e.preventDefault();
        select(current + delta);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [bookOpen, panel, current, chapters.length, select]);

  useEffect(() => {
    if (!bookOpen) return;
    book.current
      ?.querySelector<HTMLElement>("[data-active] [data-title]")
      ?.focus({ preventScroll: true });
  }, [bookOpen, book]);

  useEffect(() => {
    if (entry !== "opening") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finish = () => setEntry("open");
    const finishIfReduced = () => {
      if (motion.matches) finish();
    };
    const fallback = window.setTimeout(finish, 1600);
    motion.addEventListener("change", finishIfReduced);
    return () => {
      window.clearTimeout(fallback);
      motion.removeEventListener("change", finishIfReduced);
    };
  }, [entry]);

  return (
    <main
      className={`library ${styles.entry}`}
      aria-label="Сказочная книга Рублевки"
      data-entry={entry}
      data-prepare={preparing || undefined}
      style={mobileCover ? { "--book-mobile-cover": `url(${JSON.stringify(mobileCover)})` } as CSSProperties : undefined}
      ref={book}
    >
      <div
        className="binding"
        aria-hidden={!bookOpen}
        inert={!bookOpen}
        data-turn={
          previous === null ? undefined : previous < current ? "next" : "back"
        }
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current =
            !panel &&
            e.touches.length === 1 &&
            t.clientX > 24 &&
            t.clientX < innerWidth - 24
              ? { x: t.clientX, y: t.clientY, id: t.identifier }
              : null;
        }}
        onTouchCancel={() => {
          touch.current = null;
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          const t = e.changedTouches[0];
          if (!start || start.id !== t.identifier || e.touches.length) return;
          const dx = t.clientX - start.x,
            dy = t.clientY - start.y;
          if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.6)
            select(current + (dx < 0 ? 1 : -1));
        }}
      >
        <button
          className="bookmark"
          aria-label="Оглавление"
          aria-haspopup="dialog"
          disabled={previous !== null}
          onClick={() => setPanel(true)}
        >
          <span>Оглавление</span>
        </button>
        {chapters.map((chapter, i) => (
          <BookPage
            key={chapter.id}
            chapter={chapter}
            index={i}
            count={chapters.length}
            active={i === current}
            departing={i === previous}
            primaryHeading={bookOpen && i === current}
            artworkReady={preparing && (i === current || i === previous)}
            select={select}
          />
        ))}
      </div>
      <BookCover
        entry={entry}
        open={openBook}
        prepare={prepareBook}
        opened={() => setEntry("open")}
      />
      {panel && (
        <BookDialog contents title="Оглавление" close={closePanel}>
          <ol className="contents">
            {chapters.map((c, i) => (
              <li key={c.id}>
                <button
                  aria-current={i === current ? "page" : undefined}
                  onClick={() => {
                    setPanel(false);
                    select(i);
                  }}
                >
                  <span className="contents-number">{roman(i + 1)}</span>
                  {c.label}
                </button>
              </li>
            ))}
          </ol>
          <PublicNavigation book onNavigate={() => {
            rememberChapter(chapters[current].id);
            closePanel();
          }} />
        </BookDialog>
      )}
    </main>
  );
}
