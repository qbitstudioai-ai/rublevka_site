import { catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import type { SectionId } from "@/content/sections";

export async function guideSection(id: SectionId) {
  const [page, contacts, media] = await Promise.all([
    publicContent(id), publicContent("contacts"), publicContent("media"),
  ]);
  return { page, contact: contactLinks(contacts), catalog: catalogFor(media.items) };
}
