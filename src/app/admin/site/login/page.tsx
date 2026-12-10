import Link from "next/link";
import { redirect } from "next/navigation";
import { currentSiteUser, siteAuthConfigured } from "@/server/cms/auth";
import { siteRoleAllowsBlog } from "@/server/cms/access";
import { LoginForm } from "./form";

export const metadata = { title: "Вход в панель сайта" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const blog = (await searchParams).next === "blog";
  const user = await currentSiteUser();
  if (user && (!blog || siteRoleAllowsBlog(user.role))) {
    redirect(blog || user.role === "blog_author" ? "/admin/site/blog/new" : "/admin/site");
  }
  return (
    <div className="site-admin site-admin-login">
      <main className="sa-panel">
        {blog && <Link className="sa-back" href="/blog">← Все записки</Link>}
        <h1>{blog ? "Вход в блог" : "Вход в панель сайта"}</h1>
        {siteAuthConfigured() ? (
          <LoginForm blog={blog} />
        ) : (
          <p>Вход пока не настроен. Обратитесь к администратору сайта.</p>
        )}
      </main>
    </div>
  );
}
