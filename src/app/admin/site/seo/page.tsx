import Link from "next/link";
import { SiteShell } from "@/components/site-admin/shell";
import { sectionIds, sections } from "@/content/sections";
import { requireSiteUser } from "@/server/cms/auth";
import { listDocuments } from "@/server/cms/store";
import { Status } from "@/components/site-admin/fields";
import { eventsPath } from "../../../../../events-original/lib/shared/events-index";

export default async function SeoPages() {
  const user = await requireSiteUser();
  const records = await listDocuments();
  const keys = ["book", ...sectionIds, "partnery", ...(user.role === "admin" ? ["blog" as const] : [])] as const;
  return <SiteShell active="seo">
    <div className="sa-heading">
      <h1>SEO</h1>
      <p>Управляйте поисковыми заголовками, описаниями и индексированием страниц.</p>
      <p>Разрешение для отдельной страницы действует после официального запуска. На staging включён глобальный запрет.</p>
    </div>
    <section className="sa-panel">
      <h2>Страницы сайта</h2>
      <ul className="sa-list">
        {keys.map((key) => {
          const record = records.find((entry) => entry.key === key);
          return <li key={key}>
            <Link href={`/admin/site/seo/${key}`}>
              <span><strong>{key === "book" ? "Главная книга" : key === "partnery" ? "Партнёры" : key === "blog" ? "Блог Рублевки" : sections[key]}</strong><small> {key === "book" ? "/" : `/${key}`}</small></span>
              {record && <Status state={record.state} />}
            </Link>
          </li>;
        })}
        <li><Link href="/admin/site/seo/karta"><span>Карта комплекса</span><small>/karta</small></Link></li>
        <li><Link href="/admin/site/seo/pravila"><span>Правила посещения</span><small>/pravila</small></Link></li>
        {user.role === "admin" && <li><Link href="/admin/site/blog"><span>Отдельные записки</span><small>Редактор блога</small></Link></li>}
        <li><a href={eventsPath + "/admin/settings#events-search"}><span>SEO афиши</span><small>Админ-панель афиши</small></a></li>
        <li><a href={eventsPath + "/admin"}><span>Отдельные мероприятия</span><small>Редакторы карточек афиши</small></a></li>
      </ul>
    </section>
  </SiteShell>;
}
