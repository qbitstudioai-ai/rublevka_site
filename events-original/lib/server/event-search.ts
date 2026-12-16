import { z } from "zod";
import { searchMetadata } from "../shared/search-metadata";

type SearchRow = { seo_title: string; seo_description: string; seo_indexable: number };

export const agendaSearchFallback = {
  title: "Мероприятия — загородный комплекс «Рублевка»",
  description: "Ближайшие мероприятия загородного комплекса «Рублевка»: выберите мероприятие и зарегистрируйтесь.",
};

export const searchInput = z.object({
  seoTitle: z.string().trim().max(160).optional(),
  seoDescription: z.string().trim().max(320).optional(),
  seoIndexable: z.boolean().optional(),
});

export function searchValues(row: SearchRow) {
  return { title: row.seo_title, description: row.seo_description, indexable: row.seo_indexable === 1 };
}

export function eventSearchMetadata(row: SearchRow, fallback: { title: string; description?: string }) {
  const { title, description } = searchMetadata(searchValues(row), fallback);
  return { title: { absolute: title }, description };
}
