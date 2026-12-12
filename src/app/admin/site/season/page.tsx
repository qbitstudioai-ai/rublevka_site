import Link from "next/link";
import { notFound } from "next/navigation";
import { SeasonMediaEditor } from "@/components/site-admin/season-media-editor";
import { getCurrentSeason } from "@/server/cms/season";
import { SeasonEditor } from "@/components/site-admin/season-editor";
import { SiteShell } from "@/components/site-admin/shell";
import { requireSiteUser } from "@/server/cms/auth";
import { cmsEnabled } from "@/server/cms/public";
import { readDocument } from "@/server/cms/store";
import { getNextSeasonChange, getSeasonSelection, seasons } from "../../../../../events-original/lib/shared/season";
import { getSeasonCover } from "../../../../../events-original/lib/shared/season-assets";

export default async function SeasonSettingsPage() {
  const actor = await requireSiteUser();
  if (actor.role !== "admin") notFound();
  const [record, seasonalMedia, media, active] = await Promise.all([
    readDocument("season"), readDocument("season-media"), readDocument("media"), getCurrentSeason(),
  ]);
  const canPublish = cmsEnabled();
  const date = new Date();
  const calendar = {
    current: getSeasonSelection({ mode: "auto" }, date).season,
    next: getNextSeasonChange(date),
  };
  const covers = seasons.map((season) => ({ season, src: getSeasonCover(season) }));
  return (
    <SiteShell active="season">
      <div className="sa-heading">
        <Link className="sa-back" href="/admin/site">← Обзор сайта</Link>
        <h1>Оформление сайта</h1>
        <p>Управляйте сезоном сайта, афиши и Mini App.</p>
      </div>
      <nav className="sa-actions" aria-label="Подразделы оформления">
        <a className="sa-button" href="#season-settings">Управление сезоном</a>
        <a className="sa-button" href="#season-banners">Сезонные баннеры</a>
        <a className="sa-button" href="#season-map">Подложка карты комплекса</a>
      </nav>
      <section id="season-settings" aria-label="Управление сезоном">
        <SeasonEditor initial={record} calendar={calendar} covers={covers} canPublish={canPublish} />
      </section>
      <SeasonMediaEditor initial={{ record: seasonalMedia, media }} active={active.season} canPublish={canPublish} />
    </SiteShell>
  );
}
