"use client";

import { useEffect, useId, useRef, useState } from "react";

type Props = {
  title: string;
  text: string;
  mini?: boolean;
  heading?: string;
  triggerClassName?: string;
  triggerLabel?: string;
};

/**
 * Свиток с подробным описанием. Полотно подстраивается под объём текста.
 */
export function EventDetailsScroll({
  title,
  text,
  mini = false,
  heading = "Подробнее о мероприятии",
  triggerClassName = "button-secondary",
  triggerLabel = heading,
}: Props) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Нижний валик «съезжает» вниз на высоту полотна — свиток разворачивается сверху вниз.
      const height = sheetRef.current?.offsetHeight ?? 0;
      dialog.style.setProperty("--sheet-height", `${height}px`);
      dialog.scrollTop = 0;
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      {/* Имя для экранного диктора уточнено: «Подробнее» есть и у карточек услуг. */}
      <button
        className={mini ? "scroll-closed" : triggerClassName}
        type="button"
        aria-haspopup="dialog"
        aria-label={triggerLabel}
        onClick={() => setOpen(true)}
        data-testid="details-scroll"
      >
        {mini ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/meropriyatiya/parchment/rolled.webp" alt="" width={900} height={250} />
            <span className="scroll-closed-label">Подробнее</span>
          </>
        ) : "Подробнее"}
      </button>

      <dialog
        ref={dialogRef}
        className="scroll-dialog"
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
      >
        <div className="scroll-open">
          {/* Крестик первым в разметке: при открытии фокус встаёт на него, и свиток не прокручивается к концу. */}
          <button className="scroll-close" type="button" onClick={() => setOpen(false)} aria-label="Свернуть свиток">
            <span aria-hidden="true">×</span>
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="scroll-roll is-top" src="/meropriyatiya/parchment/roll.webp" alt="" width={1300} height={170} loading="lazy" />
          <div className="scroll-sheet" ref={sheetRef}>
            <p className="scroll-kicker">{heading}</p>
            <h2 className="scroll-title" id={titleId}>
              «{title}»
            </h2>
            <div className="scroll-text">{text.trim().replace(/\r?\n(?:[ \t]*\r?\n){2,}/g, "\n\n")}</div>
            <button className="scroll-fold" type="button" onClick={() => setOpen(false)}>
              Свернуть свиток
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="scroll-roll is-bottom" src="/meropriyatiya/parchment/roll.webp" alt="" width={1300} height={170} loading="lazy" />
        </div>
      </dialog>
    </>
  );
}
