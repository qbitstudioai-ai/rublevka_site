import Link from "next/link";
import { PhotoGallery } from "@/components/guide/gallery";
import { formatBlogDate, safeBlogLink, type BlogContent, type BlogInline, type BlogPhoto } from "@/content/blog";
import type { MediaAsset } from "@/content/media";
import { miniAppHref } from "@/content/miniapp";
import type { ReactNode } from "react";

export function NoteDate({ date }: { date: string | Date }) {
  return <time className="blog-date" dateTime={new Date(date).toISOString()}>{formatBlogDate(date)}</time>;
}

function Words({ items, mini }: { items: BlogInline[]; mini: boolean }) {
  return items.map(({ text, bold, italic, href }, index) => {
    let fragment: ReactNode = text;
    if (bold) fragment = <strong>{fragment}</strong>;
    if (italic) fragment = <em>{fragment}</em>;
    const safe = href && safeBlogLink(href);
    return safe
      ? <Link key={index} href={mini && safe.startsWith("/") ? miniAppHref(safe) : safe}>{fragment}</Link>
      : <span key={index}>{fragment}</span>;
  });
}

type BlogMedia = Readonly<Record<string, MediaAsset>>;

function blogPhotoAsset(photo: BlogPhoto, assets: BlogMedia) {
  const asset = assets[photo.id];
  return asset && { ...asset, alt: photo.alt };
}

function Picture({ photo, assets, cover = false, priority = false }: {
  photo: BlogPhoto; assets: BlogMedia; cover?: boolean; priority?: boolean;
}) {
  const asset = blogPhotoAsset(photo, assets);
  if (!asset) return null;
  return <figure className="blog-picture">
    <PhotoGallery photos={[asset]} cover={cover} priority={priority} />
    {photo.caption && <figcaption>{photo.caption}</figcaption>}
  </figure>;
}

export function BlogArticle({ content, displayTitle, date, signature, assets, mini = false }: {
  content: BlogContent; displayTitle?: string; date?: string | Date | null; signature: string; assets: BlogMedia; mini?: boolean;
}) {
  const gallery = content.gallery.flatMap((photo, index) => {
    const asset = blogPhotoAsset(photo, assets);
    return asset ? [{ ...asset, id: asset.id + "-" + index, caption: photo.caption }] : [];
  });
  const captions = Object.fromEntries(gallery.map(({ id, caption }) => [id, caption]));
  return (
    <article className="guide-editorial blog-article">
      <header className="blog-article-heading">
        {date && <NoteDate date={date} />}
        <h1 aria-label={displayTitle ? content.title : undefined}>{displayTitle || content.title || "Записка без названия"}</h1>
        <div className="guide-divider" aria-hidden="true" />
      </header>
      {content.cover && <Picture photo={content.cover} assets={assets} cover priority />}
      <div className="blog-prose">
        {content.blocks.map((block, index) => {
          if (block.kind === "photo") return <Picture key={index} photo={block.photo} assets={assets} cover />;
          if (block.kind === "list") {
            const List = block.ordered ? "ol" : "ul";
            return <List key={index}>{block.items.map((line, i) => <li key={i}><Words items={line} mini={mini} /></li>)}</List>;
          }
          const Tag = block.kind === "heading" ? "h2" : "p";
          return <Tag key={index}><Words items={block.text} mini={mini} /></Tag>;
        })}
      </div>
      {gallery.length > 0 && <PhotoGallery photos={gallery} captions={captions} />}
      <p className="blog-signature">{signature}</p>
    </article>
  );
}
