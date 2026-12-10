"use client";
import { useRef, useState, type CSSProperties } from "react";
import type { MediaAsset } from "@/content/media";
import { MediaFrame } from "../ui/media-frame";

export function PhotoGallery({ photos, cover = false, captions }: {
  photos: readonly MediaAsset[]; cover?: boolean; captions?: Readonly<Record<string, string>>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const canNavigate = photos.length > 1;
  const active = index === null ? null : photos[index] ?? photos[0];
  const move = (step: number) => {
    if (canNavigate) setIndex((i) => ((i ?? 0) + step + photos.length) % photos.length);
  };
  if (!photos.length) return null;

  return (
    <>
      <ul className={cover ? "photo-grid photo-grid-cover" : "photo-grid"}>
        {photos.map((photo, i) => {
          return (
            <li key={photo.id} style={cover ? {
              "--book-photo-width": `${photo.width}px`,
              "--book-photo-aspect": `${photo.width} / ${photo.height}`,
            } as CSSProperties : undefined}>
              <a
                href={photo.src}
                aria-haspopup="dialog"
                onClick={(e) => {
                  if (
                    e.metaKey ||
                    e.ctrlKey ||
                    e.altKey ||
                    e.shiftKey ||
                    !dialog.current
                  )
                    return;
                  e.preventDefault();
                  setIndex(i);
                  dialog.current.showModal();
                }}
              >
                <MediaFrame
                  asset={photo}
                  sizes={cover ? "(max-width: 760px) 94vw, 68rem" : "(max-width: 700px) 92vw, 32vw"}
                  eager={cover}
                />
                {!cover && <span>
                  {captions?.[photo.id] || photo.alt}
                  <b aria-hidden="true">↗</b>
                </span>}
              </a>
            </li>
          );
        })}
      </ul>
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
          onTouchStart={(event) => {
            const finger = event.touches[0];
            touchStart.current = canNavigate && event.touches.length === 1
              ? { x: finger.clientX, y: finger.clientY } : null;
          }}
          onTouchCancel={() => { touchStart.current = null; }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            touchStart.current = null;
            const finger = event.changedTouches[0];
            if (!start || !finger || event.touches.length) return;
            const dx = finger.clientX - start.x;
            const dy = finger.clientY - start.y;
            if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
          }}>
          <MediaFrame asset={active} sizes="90vw" eager />
        </div>}
        {active && <div className="viewer-tools">
          {canNavigate && <button onClick={() => move(-1)} aria-label="Предыдущее фото">
            ←
          </button>}
          <p aria-live="polite">
            {canNavigate && `${(index ?? 0) + 1} / ${photos.length} · `}{active.alt}
          </p>
          {canNavigate && <button onClick={() => move(1)} aria-label="Следующее фото">
            →
          </button>}
        </div>}
      </dialog>
    </>
  );
}
