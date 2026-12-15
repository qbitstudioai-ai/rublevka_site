import { siteIndexing } from "../../events-original/lib/shared/site-indexing";

const indexing = siteIndexing();

export const isIndexingEnabled = indexing.enabled;
export const getSiteUrl = () => new URL(indexing.origin.href);
