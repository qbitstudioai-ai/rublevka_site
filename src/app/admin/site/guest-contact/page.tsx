import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site-admin/shell";
import { requireSiteUser } from "@/server/cms/auth";
import { readGuestContactSettings } from "@/server/cms/guest-contact";
import { updateGuestContact } from "./actions";

export default async function GuestContactPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireSiteUser();
  if (user.role !== "admin") notFound();
  const [settings, query] = await Promise.all([readGuestContactSettings(), searchParams]);
  return (
    <SiteShell active="guest-contact">
      <div className="sa-heading">
        <h1>Связь с гостями</h1>
        <p>Выберите, какие каналы показывать в кнопке связи на сайте.</p>
      </div>
      <form action={updateGuestContact} className="sa-panel sa-stack">
        {query.saved && <p role="status">Настройки сохранены.</p>}
        {query.error === "max" && <p role="alert">Укажите ссылку на администратора в формате https://max.ru/…</p>}
        {query.error === "save" && <p role="alert">Не удалось сохранить настройки. Повторите попытку.</p>}
        <label className="sa-check">
          <input name="webEnabled" type="checkbox" defaultChecked={settings.webEnabled} />
          Показывать чат на сайте
        </label>
        <label className="sa-check">
          <input name="maxEnabled" type="checkbox" defaultChecked={settings.maxEnabled} />
          Показывать MAX
        </label>
        <label className="sa-field">
          Ссылка на администратора в MAX
          <input name="maxUrl" type="url" maxLength={512} defaultValue={settings.maxUrl} placeholder="https://max.ru/…" aria-describedby="max-link-hint" />
          <small id="max-link-hint">В MAX откройте «Контакты» → «Пригласить по ссылке» и вставьте ссылку аккаунта администратора.</small>
        </label>
        <label className="sa-check">
          <input name="telegramEnabled" type="checkbox" defaultChecked={settings.telegramEnabled} />
          Показывать бота в Telegram
        </label>
        <div><button className="sa-button" type="submit">Сохранить</button></div>
      </form>
    </SiteShell>
  );
}
