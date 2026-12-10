import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogEditorPreview } from "@/components/site-admin/blog-preview";
import { blogNotes, blogPath, blogPreviewPath, findBlogNote, type BlogNote } from "@/content/blog";
import "../../../(public)/[section]/guide.css";
import "../../../(public)/[section]/lodging.css";
import "../../../(public)/[section]/storybook.css";
import "../../../(public)/blog/blog.css";
import "./preview.css";

export const metadata: Metadata = { title: "Макет редактора блога" };

type Props = { searchParams: Promise<{ mode?: string; slug?: string }> };

export default async function Page({ searchParams }: Props) {
  const { mode, slug } = await searchParams;
  if (process.env.BLOG_REVIEW_MODE !== "demo") notFound();

  if (mode !== "editor") {
    return (
      <div className="site-admin site-admin-login">
        <main className="sa-panel">
          <Link className="sa-back" href={blogPath}>← Все записки</Link>
          <h1>Вход в блог</h1>
          <p className="sa-hint">Макет формы входа для художественной приёмки.</p>
          <label className="sa-field">Логин<input type="text" disabled /></label>
          <label className="sa-field">Пароль<input type="password" disabled /></label>
          <button className="sa-button sa-button-primary" type="button" disabled>Войти</button>
          <Link className="sa-button" href={blogPreviewPath + "?mode=editor"}>Открыть макет редактора</Link>
        </main>
      </div>
    );
  }

  const notes = blogNotes("demo");
  const selected = slug ? findBlogNote(slug, notes)?.note ?? notFound() : undefined;
  const initial: BlogNote = selected ?? {
    date: new Date().toISOString().slice(0, 10), title: "", paragraphs: [], slug: "", photos: [],
  };

  return (
    <div className="site-admin blog-cms">
      <aside className="sa-sidebar">
        <div className="sa-brand"><div><strong>Рублевка</strong><small>Управление сайтом</small></div></div>
        <nav className="sa-nav" aria-label="Записки">
          <Link href={blogPreviewPath + "?mode=editor"} aria-current={selected ? undefined : "page"}>Новая запись</Link>
          {notes.map((note) => <Link key={note.slug} href={blogPreviewPath + "?mode=editor&slug=" + note.slug}
            aria-current={selected?.slug === note.slug ? "page" : undefined}>{note.title}</Link>)}
        </nav>
      </aside>
      <main className="sa-main">
        <div className="sa-top"><Link href={blogPath}>← Все записки</Link></div>
        <div className="sa-content">
          <header className="sa-heading">
            <h1>{selected ? "Редактирование записки" : "Новая запись"}</h1>
            <p>Демонстрационный редактор. Изменения действуют только до ухода со страницы.</p>
          </header>
          <BlogEditorPreview initial={initial} key={initial.slug} />
        </div>
      </main>
    </div>
  );
}
