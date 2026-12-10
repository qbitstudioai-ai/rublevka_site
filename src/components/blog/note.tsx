import { PhotoGallery } from "@/components/guide/gallery";
import { resolveMedia } from "@/content/media";
import { blogSettings, formatBlogDate, type BlogNote } from "@/content/blog";

export function NoteDate({ date }: { date: string }) {
  return <time className="blog-date" dateTime={date}>{formatBlogDate(date)}</time>;
}

export function BlogArticle({ note, signature = blogSettings.signature }: { note: BlogNote; signature?: string }) {
  const [cover, ...gallery] = note.photos.map(resolveMedia);
  return (
    <article className="guide-editorial blog-article">
      <header className="blog-article-heading">
        <NoteDate date={note.date} />
        <h1>{note.title}</h1>
        <div className="guide-divider" aria-hidden="true" />
      </header>
      {cover && <PhotoGallery photos={[cover]} cover />}
      <div className="blog-prose">
        {note.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
      {gallery.length > 0 && <PhotoGallery photos={gallery} />}
      <p className="blog-signature">{signature}</p>
    </article>
  );
}
