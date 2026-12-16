import { isIndexingEnabled } from "@/server/site-url";
import { searchMetadata, type SearchOverrides } from "../../../events-original/lib/shared/search-metadata";

export function pageSearchMetadata(
  canonical: string,
  overrides: SearchOverrides | undefined,
  fallback: { title: string; description?: string },
  permitted = true,
) {
  const { title, description } = searchMetadata(overrides, fallback);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots: { index: isIndexingEnabled && permitted && overrides?.indexable !== false, follow: isIndexingEnabled },
  };
}
