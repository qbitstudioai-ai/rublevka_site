import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site-admin/shell";
import { BlogEditor } from "@/components/site-admin/blog-editor";
import { blogAdminPath } from "@/content/blog";
import { requireBlogUser } from "@/server/cms/auth";
import { privateBlogMedia, readBlogNote } from "@/server/cms/blog";
import { publicContent } from "@/server/cms/public";

export const metadata = { title: "Редактор блога" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireBlogUser();
  const { id } = await params;
  const [record, settings] = await Promise.all([id === "new" ? null : readBlogNote(id), publicContent("blog")]);
  if (id !== "new" && !record) notFound();
  const assets = record ? await privateBlogMedia(record.draft) : {};
  return <SiteShell active="blog">
    <header className="sa-heading">
      <Link className="sa-back" href={blogAdminPath}>← Все записки</Link>
      <h1>{record ? "Редактирование записки" : "Новая запись"}</h1>
    </header>
    <BlogEditor key={id} initial={record} assets={assets} signature={settings.signature} />
  </SiteShell>;
}
