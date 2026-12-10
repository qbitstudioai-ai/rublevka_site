import Link from "next/link";
import { SiteShell } from "@/components/site-admin/shell";
import { blogAdminPath, blogTitle, formatBlogDate } from "@/content/blog";
import { requireBlogUser } from "@/server/cms/auth";
import { listBlogNotes } from "@/server/cms/blog";

export const metadata = { title: blogTitle };

export default async function Page() {
  const user = await requireBlogUser();
  const notes = await listBlogNotes();
  return <SiteShell active="blog">
    <header className="sa-heading">
      <h1>{blogTitle}</h1>
      <div className="sa-actions">
        <Link className="sa-button sa-button-primary" href={blogAdminPath + "/new"}>Новая запись</Link>
        {user.role === "admin" && <Link className="sa-button" href={blogAdminPath + "/settings"}>Настройки страницы и SEO</Link>}
      </div>
    </header>
    <section className="sa-panel">
      <h2>Записки</h2>
      {notes.length ? <ul className="sa-list">{notes.map(({ id, title, visible, deleted, publishedAt }) =>
        <li key={id}><Link href={blogAdminPath + "/" + id}>
          <strong>{title || "Записка без названия"}</strong>
          <small>{deleted ? "Удалена" : visible && publishedAt ? "Опубликована " + formatBlogDate(publishedAt)
            : publishedAt ? "Снята с публикации" : "Черновик"}</small>
        </Link></li>,
      )}</ul> : <p>Записок пока нет.</p>}
    </section>
  </SiteShell>;
}
