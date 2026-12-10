import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogPage } from "@/components/blog/blog-page";
import { BlogArticle } from "@/components/blog/note";
import { blogNotes, blogPath, findBlogNote, previewRobots } from "@/content/blog";

type Props = { params: Promise<{ slug: string }> };

function getNote(slug: string) {
  return findBlogNote(slug, blogNotes(process.env.BLOG_REVIEW_MODE)) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { note } = getNote((await params).slug);
  return {
    title: note.title,
    description: note.paragraphs[0],
    alternates: { canonical: blogPath + "/" + note.slug },
    robots: previewRobots,
  };
}

export default async function Page({ params }: Props) {
  const { note, older, newer } = getNote((await params).slug);
  return (
    <BlogPage>
      <div className="blog-reading">
        <Link className="back-to-book" href={blogPath}>← Все записки</Link>
        <BlogArticle note={note} />
        {(older || newer) && <nav className="blog-neighbours" aria-label="Соседние записки">
          {older && <Link rel="prev" href={blogPath + "/" + older.slug}>
            <span>← Предыдущая записка</span><strong>{older.title}</strong>
          </Link>}
          {newer && <Link rel="next" href={blogPath + "/" + newer.slug}>
            <span>Следующая записка →</span><strong>{newer.title}</strong>
          </Link>}
        </nav>}
      </div>
    </BlogPage>
  );
}
