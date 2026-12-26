import { notFound } from "next/navigation";
import { ExtraServicesCategoryPage } from "@/components/guide/extra-services";
import { extraServicesCategoryHref, extraServicesKey } from "@/content/extra-services";
import { catalogAsset, catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { isPublishedExtraServicesCategory } from "@/server/cms/extra-services";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { JsonLd } from "../../../../../events-original/components/JsonLd";
import { webPage } from "../../../../../events-original/lib/shared/published-metadata";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ category: string }> };

async function categoryContent({ params }: Props) {
  const { category: id } = await params;
  const page = await publicContent(extraServicesKey);
  const category = page.categories.find((category) => category.id === id && isPublishedExtraServicesCategory(category));
  if (!category) notFound();
  return category;
}

export async function generateMetadata(props: Props) {
  const [category, media] = await Promise.all([categoryContent(props), publicContent("media")]);
  return pageSearchMetadata(extraServicesCategoryHref(category.id), undefined, {
    title: `${category.name} — доп. услуги «Рублевки»`,
    description: `Услуги тематики «${category.name}» в загородном комплексе «Рублевка».`,
  }, true, category.photo ? catalogAsset(catalogFor(media.items), category.photo) : undefined);
}

export default async function Page(props: Props) {
  const [category, media, contacts] = await Promise.all([
    categoryContent(props), publicContent("media"), publicContent("contacts"),
  ]);
  return (
    <>
      <ExtraServicesCategoryPage category={category} catalog={catalogFor(media.items)} contact={contactLinks(contacts)} />
      {isIndexingEnabled && <JsonLd nodes={[
        webPage(getSiteUrl(), extraServicesCategoryHref(category.id), "CollectionPage", category.name),
      ]} />}
    </>
  );
}
