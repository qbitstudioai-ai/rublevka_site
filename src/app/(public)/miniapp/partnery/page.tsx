import type { Metadata } from "next";
import { PartnersPage } from "@/components/guide/partners-page";
import { catalogFor, publicContent } from "@/server/cms/public";
import { getSeasonMedia } from "@/server/cms/season";
import { partnersTitle } from "@/server/cms/partners";
import "../../partnery/partners.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: partnersTitle };

export default async function Page() {
  const [page, media, bannerPhoto] = await Promise.all([
    publicContent("partnery"), publicContent("media"), getSeasonMedia("partnery"),
  ]);
  return <PartnersPage page={page} catalog={catalogFor(media.items)} bannerPhoto={bannerPhoto} mini />;
}
