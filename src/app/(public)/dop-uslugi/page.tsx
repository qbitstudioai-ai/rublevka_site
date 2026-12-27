import { cache } from "react";
import { ExtraServicesIndex } from "@/components/guide/extra-services";
import { extraServicesDescription, extraServicesKey, extraServicesPath, extraServicesSearchTitle as title } from "@/content/extra-services";
import { catalogAsset, catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { isPublishedExtraServicesCategory } from "@/server/cms/extra-services";
import { schemaImages } from "@/server/cms/published-schema";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { getSeasonMedia } from "@/server/cms/season";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { JsonLd } from "../../../../events-original/components/JsonLd";
import { webPage } from "../../../../events-original/lib/shared/published-metadata";

export const dynamic = "force-dynamic";

const getPage = cache(async () => {
  const [page, media, seasonalPhoto] = await Promise.all([
    publicContent(extraServicesKey), publicContent("media"), getSeasonMedia(extraServicesKey),
  ]);
  const catalog = catalogFor(media.items);
  const photo = seasonalPhoto ?? (page.photo ? catalogAsset(catalog, page.photo) : undefined);
  return { page, catalog, photo, indexable: page.categories.some(isPublishedExtraServicesCategory) };
});

export async function generateMetadata() {
  const { photo, indexable } = await getPage();
  return pageSearchMetadata(extraServicesPath, undefined, { title, description: extraServicesDescription }, indexable, photo);
}

export default async function Page() {
  const [{ page, catalog, photo, indexable }, contacts] = await Promise.all([getPage(), publicContent("contacts")]);
  return (
    <>
      <ExtraServicesIndex page={page} catalog={catalog} contact={contactLinks(contacts)} bannerPhoto={photo} />
      {isIndexingEnabled && indexable && <JsonLd nodes={[{
        ...webPage(getSiteUrl(), extraServicesPath, "CollectionPage", title, extraServicesDescription),
        image: schemaImages([photo]),
      }]} />}
    </>
  );
}
