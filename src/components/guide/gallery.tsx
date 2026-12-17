"use client";
import { useRef, useState, type CSSProperties, type TouchEvent } from "react";
import type { MediaAsset } from "@/content/media";
import { MediaFrame } from "../ui/media-frame";

function GalleryNavigation({ move, children }: {
  move?: (step: number) => void; children: string;
}) {
  return <div className="viewer-tools">
    {move && <button type="button" onClick={() => move(-1)} aria-label="Предыдущее фото">←</button>}
    <p aria-live="polite">{children}</p>
    {move && <button type="button" onClick={() => move(1)} aria-label="Следующее фото">→</button>}
  </div>;
}

export function PhotoGallery({ photos, cover = false, priority = cover, captions, carousel = false }: {
  photos: readonly MediaAsset[]; cover?: boolean; priority?: boolean; captions?: Readonly<Record<string, string>>; carousel?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [index, setIndex] = useState<number | null>(null);
  const [slide, setSlide] = useState(0);
  const canNavigate = photos.length > 1;
  const active = index === null ? null : photos[index] ?? photos[0];
  const currentSlide = photos[slide] ? slide : 0;
  const wrap = (position: number) => (position + photos.length) % photos.length;
  const move = (step: number) => {
    if (canNavigate) setIndex((i) => wrap((i ?? 0) + step));
  };
  const moveSlide = (step: number) => setSlide((i) => wrap((photos[i] ? i : 0) + step));

  function startSwipe(event: TouchEvent) {
    const finger = event.touches[0];
    touchStart.current = canNavigate && event.touches.length === 1
      ? { x: finger.clientX, y: finger.clientY } : null;
  }

  function cancelSwipe() {
    touchStart.current = null;
  }

  function finishSwipe(event: TouchEvent, onSwipe: (step: number) => void) {
    const start = touchStart.current;
    touchStart.current = null;
    const finger = event.changedTouches[0];
    if (!start || !finger || event.touches.length) return;
    const dx = finger.clientX - start.x;
    const dy = finger.clientY - start.y;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1);
  }

  if (!photos.length) return null;
  const displayed = carousel ? [photos[currentSlide]] : photos;

  return (
    <>
      <ul className={carousel ? "photo-grid photo-grid--carousel" : cover ? "photo-grid photo-grid-cover" : "photo-grid"}>
        {displayed.map((photo, i) => {
          return (
            <li key={carousel ? "slide" : photo.id} style={cover ? {
              "--book-photo-width": `${photo.width}px`,
              "--book-photo-aspect": `${photo.width} / ${photo.height}`,
            } as CSSProperties : undefined}>
              <a
                href={photo.src}
                aria-haspopup="dialog"
                aria-label={carousel ? `Увеличить фото: ${photo.alt}` : undefined}
                onTouchStart={carousel ? startSwipe : undefined}
                onTouchCancel={carousel ? cancelSwipe : undefined}
                onTouchEnd={carousel ? (event) => finishSwipe(event, (step) => {
                  swiped.current = true;
                  moveSlide(step);
                }) : undefined}
                onPointerDown={carousel ? () => { swiped.current = false; } : undefined}
                onClick={(e) => {
                  if (carousel && swiped.current && e.detail > 0) {
                    e.preventDefault();
                    swiped.current = false;
                    return;
                  }
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.altKey ||
                    e.shiftKey ||
                    !dialog.current
                  )
                    return;
                  e.preventDefault();
                  setIndex(carousel ? currentSlide : i);
                  dialog.current.showModal();
                }}
              >
                <MediaFrame
                  asset={photo}
                  sizes={carousel ? "(max-width: 760px) 88vw, 22vw"
                    : cover ? "(max-width: 760px) 94vw, 68rem" : "(max-width: 700px) 92vw, 32vw"}
                  eager={priority}
                  fetchPriority={priority ? "high" : undefined}
                />
                {!cover && !carousel && <span>
                  {captions?.[photo.id] || photo.alt}
                  <b aria-hidden="true">↗</b>
                </span>}
              </a>
            </li>
          );
        })}
      </ul>
      {carousel && canNavigate && <GalleryNavigation move={moveSlide}>
        {`${currentSlide + 1} / ${photos.length}`}
      </GalleryNavigation>}
      <dialog
        className="photo-viewer"
        ref={dialog}
        aria-label="Просмотр фотографий"
        onClose={() => { touchStart.current = null; setIndex(null); }}
        onKeyDown={(e) => {
          if (canNavigate && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
            e.preventDefault();
            move(e.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        <button
          className="viewer-close"
          onClick={() => dialog.current?.close()}
        >
          Закрыть ×
        </button>
        {active && <div className="viewer-image"
          onTouchStart={startSwipe} onTouchCancel={cancelSwipe}
          onTouchEnd={(event) => finishSwipe(event, move)}>
          <MediaFrame asset={active} sizes="90vw" eager original />
        </div>}
        {active && <GalleryNavigation move={canNavigate ? move : undefined}>
          {`${canNavigate ? `${(index ?? 0) + 1} / ${photos.length} · ` : ""}${active.alt}`}
        </GalleryNavigation>}
      </dialog>
    </>
  );
}
