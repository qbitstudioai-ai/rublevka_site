import type { Metadata } from "next";
import { PartnersPage } from "@/components/guide/partners-page";
import { catalogFor, publicContent } from "@/server/cms/public";
import { partnersTitle } from "@/server/cms/partners";
import "../../partnery/partners.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: partnersTitle };

export default async function Page() {
  const [page, media] = await Promise.all([publicContent("partnery"), publicContent("media")]);
  return <PartnersPage page={page} catalog={catalogFor(media.items)} mini />;
}
