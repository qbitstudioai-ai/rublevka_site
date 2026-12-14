"use client";

import { useState } from "react";
import type { ImageAsset } from "../lib/types";
import { EventPhoto } from "./EventPhoto";
import { EventPoster } from "./EventPoster";

type Props = {
  cover: ImageAsset | null;
  gallery?: ImageAsset[];
  fit: "cover" | "contain";
  title: string;
  detail?: {
    caption: string | null;
    dateBadge?: { day: string; month: string };
    closed: boolean;
  };
};

export function EventMedia({ cover, gallery = [], fit, title, detail }: Props) {
  const [index, setIndex] = useState(0);
  const images = cover ? [cover, ...gallery] : gallery;
  if (!images.length) return null;
  const current = index % images.length;
  const image = images[current];

  const slide = fit === "contain"
    ? detail
      ? <EventPoster image={image} title={title} {...detail} />
      : (
        <figure className="event-card-poster">
          <span className="poster-sheet">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="poster-image" src={image.src} alt="" loading="lazy" />
          </span>
        </figure>
      )
    : (
      <figure className={detail ? "hero-photo" : "event-card-photo"}>
        <EventPhoto image={image} decorative={!detail} lazy={!detail} />
        {detail?.caption && <figcaption className="photo-caption">{detail.caption}</figcaption>}
      </figure>
    );

  if (images.length === 1) return slide;
  const move = (offset: number) => setIndex((previous) => (previous + offset + images.length) % images.length);
  return (
    <div className="event-carousel" role="group" aria-roledescription="карусель" aria-label={`Фотографии «${title}»`}>
      {slide}
      <div className="event-carousel-controls">
        <button className="button-secondary" type="button" aria-label="Предыдущее фото" onClick={() => move(-1)}>←</button>
        <span aria-live="polite">Фото {current + 1} из {images.length}</span>
        <button className="button-secondary" type="button" aria-label="Следующее фото" onClick={() => move(1)}>→</button>
      </div>
    </div>
  );
}
