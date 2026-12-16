import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { searchMetadata, type SearchOverrides } from "../../../events-original/lib/shared/search-metadata";
import { sharingMetadata, type ShareImage } from "../../../events-original/lib/shared/published-metadata";

export function pageSearchMetadata(
  canonical: string,
  overrides: SearchOverrides | undefined,
  fallback: { title: string; description?: string },
  permitted = true,
  image?: ShareImage,
  article?: { publishedTime?: string; modifiedTime?: string },
) {
  const { title, description } = searchMetadata(overrides, fallback);
  return sharingMetadata({
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots: { index: isIndexingEnabled && permitted && overrides?.indexable !== false, follow: isIndexingEnabled },
  }, getSiteUrl(), image, article);
}
