import Image from "next/image";
import type { CSSProperties } from "react";
import type { ImageAsset } from "../lib/types";

type Props = {
  image: ImageAsset;
  /** Фото рядом с названием — для экранного диктора декоративное. */
  decorative?: boolean;
  lazy?: boolean;
  className?: string;
  original?: boolean;
};

/**
 * Горизонтальное фото мероприятия (режим «Заполнить рамку») внутри рамки с position: relative
 * и overflow: hidden: фото заполняет рамку, края обрезаются. Афиши показывает EventPoster.
 */
export function EventPhoto({
  image, decorative = false, lazy = false, className = "photo-main", original = false,
}: Props) {
  const alt = decorative ? "" : image.alt;
  const loading = lazy ? "lazy" : "eager";
  if (image.width && image.height && !original) {
    const reservePoster = className === "poster-image" && decorative;
    const posterSize = reservePoster ? {
      "--poster-source-width": `${image.width}px`,
      "--poster-source-ratio": image.width / image.height,
    } as CSSProperties : undefined;
    return <Image className={className} src={image.src} alt={alt} loading={loading}
      width={image.width} height={image.height} quality={85}
      style={posterSize} data-reserve-poster={reservePoster || undefined}
      onLoad={reservePoster ? (event) => {
        event.currentTarget.removeAttribute("data-reserve-poster");
      } : undefined}
      sizes={className === "poster-image"
        ? "(max-width: 760px) calc(100vw - 3rem), 32rem"
        : "(max-width: 950px) 100vw, 55vw"} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={image.src} alt={alt} loading={loading} decoding="async"
      width={image.width} height={image.height} />
  );
}
