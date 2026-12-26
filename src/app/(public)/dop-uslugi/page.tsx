import { ExtraServicesIndex } from "@/components/guide/extra-services";
import { extraServicesDescription, extraServicesKey, extraServicesPath, extraServicesSearchTitle as title } from "@/content/extra-services";
import { catalogAsset, catalogFor, contactLinks, publicContent } from "@/server/cms/public";
import { isPublishedExtraServicesCategory } from "@/server/cms/extra-services";
import { pageSearchMetadata } from "@/server/cms/search-metadata";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { JsonLd } from "../../../../events-original/components/JsonLd";
import { webPage } from "../../../../events-original/lib/shared/published-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const [page, media] = await Promise.all([publicContent(extraServicesKey), publicContent("media")]);
  return pageSearchMetadata(extraServicesPath, undefined, { title, description: extraServicesDescription },
    page.categories.some(isPublishedExtraServicesCategory), page.photo ? catalogAsset(catalogFor(media.items), page.photo) : undefined);
}

export default async function Page() {
  const [page, media, contacts] = await Promise.all([
    publicContent(extraServicesKey), publicContent("media"), publicContent("contacts"),
  ]);
  return (
    <>
      <ExtraServicesIndex page={page} catalog={catalogFor(media.items)} contact={contactLinks(contacts)} />
      {isIndexingEnabled && page.categories.some(isPublishedExtraServicesCategory) && <JsonLd nodes={[
        webPage(getSiteUrl(), extraServicesPath, "CollectionPage", title, extraServicesDescription),
      ]} />}
    </>
  );
}
