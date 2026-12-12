import Link from "next/link";
import { notFound } from "next/navigation";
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
  const record = await readDocument("season");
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
      <SeasonEditor initial={record} calendar={calendar} covers={covers} canPublish={cmsEnabled()} />
    </SiteShell>
  );
}
