import Link from "next/link";
import type { ReactNode } from "react";
import { GuideFooter, GuideHeader, GuidePageHeading } from "@/components/guide/guide-page";
import { MediaFrame } from "@/components/ui/media-frame";
import { blogBanner, blogPath, blogPreviewPath, blogSettings, type BlogNote } from "@/content/blog";
import { mediaCatalog } from "@/content/media";
import { contactLinks, publicContent } from "@/server/cms/public";
import { NoteDate } from "./note";

export async function BlogPage({ children, index = false }: { children: ReactNode; index?: boolean }) {
  const contact = contactLinks(await publicContent("contacts"));
  return (
    <div className="guest-guide storybook guide-blog" data-section={index ? "blog" : undefined}>
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      <GuideHeader />
      <main className="guide-body" id="guest-content">{children}</main>
      <GuideFooter contact={contact} />
    </div>
  );
}

export function NoteCard({ note }: { note: BlogNote }) {
  const [cover] = note.photos;
  return (
    <article className="guide-object blog-card" data-photo={Boolean(cover)}>
      {cover && <MediaFrame mediaId={cover} sizes="(max-width: 760px) 90vw, (max-width: 1200px) 35vw, 25rem" />}
      <div className="guide-object-copy">
        <NoteDate date={note.date} />
        <h2>{note.title}</h2>
        <p>{note.paragraphs[0]}</p>
        <div className="guide-divider" aria-hidden="true" />
        <Link className="guide-action lodging-more" href={blogPath + "/" + note.slug}
          aria-label={"Читать подробнее: " + note.title}>Читать подробнее</Link>
      </div>
    </article>
  );
}

const blogCatalog = { ...mediaCatalog, [blogBanner.id]: blogBanner };

export function BlogIndex({ notes, preview }: { notes: readonly BlogNote[]; preview: boolean }) {
  const { title, subtitle, intro } = blogSettings;
  return (
    <BlogPage index>
      <GuidePageHeading
        page={{ photo: blogBanner.id, heading: title, caption: "" }}
        catalog={blogCatalog} lodging={false} intro={subtitle}
        banner={{ heading: title, subtitle }}
      />
      <div className="guide-divider" aria-hidden="true" />
      <div className="guide-editorial guide-section-intro">
        <div className="guide-section-copy"><p>{intro}</p></div>
      </div>
      <section className="guide-details guide-details--after-divider blog-feed" aria-label="Записки">
        {preview && <div className="blog-toolbar">
          <Link className="guide-action" href={blogPreviewPath}>Новая запись</Link>
        </div>}
        {notes.length > 0
          ? <div className="guide-objects blog-notes">{notes.map((note) => <NoteCard key={note.slug} note={note} />)}</div>
          : <p className="guide-editorial blog-empty">Здесь появятся первые записки Хозяйки.</p>}
      </section>
    </BlogPage>
  );
}
