import { catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { getSeasonMedia } from "@/server/cms/season";
import type { SectionId } from "@/content/sections";
import { cache } from "react";

export const guideSection = cache(async (id: SectionId) => {
  const [page, contacts, media, bannerPhoto] = await Promise.all([
    publicContent(id), publicContent("contacts"), publicContent("media"), getSeasonMedia(id),
  ]);
  return { page, contact: contactLinks(contacts), catalog: catalogFor(media.items), bannerPhoto };
});
