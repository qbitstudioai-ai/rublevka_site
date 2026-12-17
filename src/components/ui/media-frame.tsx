import Image from "next/image";

import { resolveMedia, type MediaId, type MediaAsset } from "@/content/media";

type MediaFrameProps = {
  sizes: string;
  className?: string;
  eager?: boolean;
  fetchPriority?: "high";
  original?: boolean;
} & (
  { asset: MediaAsset; mediaId?: never } | { mediaId: MediaId; asset?: never }
);

export function MediaFrame({
  mediaId,
  asset: supplied,
  sizes,
  className = "",
  eager = false,
  fetchPriority,
  original = false,
}: MediaFrameProps) {
  const asset = supplied ?? resolveMedia(mediaId!);
  const cmsPhoto = asset.src.startsWith("/cms-media/") && !asset.src.startsWith("/cms-media/blog/");
  // Keep the original detail in the full-size CMS hero, especially foliage and textures.
  const fullSize = original || (cmsPhoto && fetchPriority === "high");

  return (
    <figure
      className={`media-frame ${className}`.trim()}
      data-media-id={asset.id}
    >
      <Image
        className="media-frame__image"
        src={asset.src}
        alt={asset.alt}
        width={asset.width}
        height={asset.height}
        sizes={sizes}
        unoptimized={fullSize || asset.src.startsWith("/cms-media/blog/") || asset.src.startsWith("/admin/site/blog/media/")}
        quality={cmsPhoto ? 82 : 75}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={fetchPriority}
        style={{ objectPosition: asset.focalPoint }}
      />
    </figure>
  );
}
