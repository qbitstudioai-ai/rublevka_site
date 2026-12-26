import type { MetadataRoute } from "next";

import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { guestRulesHref, hasGuestRules } from "@/content/guest-rules";
import { indexableBlogNotes } from "@/server/cms/blog";
import { blogPath } from "@/content/blog";
import { extraServicesCategoryHref, extraServicesKey, extraServicesPath } from "@/content/extra-services";
import { isPublishedExtraServicesCategory } from "@/server/cms/extra-services";
import { cmsEnabled, publicContent } from "@/server/cms/public";
import { guideObjectHref, isObjectGuideSection, sectionIds } from "@/content/sections";
import { accommodationHref } from "@/content/stay-request";
import { partnersPath } from "@/server/cms/partners";
import { isPublishedAccommodation } from "@/server/cms/model";
import { eventsSitemapPaths } from "@/server/events/indexing";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexingEnabled) {
    return [];
  }

  const siteUrl = getSiteUrl();
  const [events, book, contacts, partners, extraServices, pages, [blog, notes]] = await Promise.all([
    eventsSitemapPaths(siteUrl),
    publicContent("book"),
    publicContent("contacts"),
    publicContent("partnery"),
    publicContent(extraServicesKey),
    Promise.all(sectionIds.map((id) => publicContent(id))),
    cmsEnabled() ? Promise.all([publicContent("blog"), indexableBlogNotes()]) : [null, []] as const,
  ]);
  const href = (path: string) => new URL(path, siteUrl).href;
  const lodging = pages[sectionIds.indexOf("prozhivanie")];
  const serviceCategories = extraServices.categories.filter(isPublishedExtraServicesCategory);
  const entries = [
    ...(contacts.mapSeo?.indexable !== false ? [{ url: href("/karta") }] : []),
    ...events.map((path) => ({ url: href(path) })),
    ...((blog?.seo?.indexable ?? blog?.indexable) ? [{ url: href(blogPath) }] : []),
    ...notes.map(({ slug, lastModified }) => ({
      url: href(blogPath + "/" + slug),
      ...(lastModified ? { lastModified } : {}),
    })),
    ...((partners.seo?.indexable ?? partners.indexable) ? [{ url: href(partnersPath) }] : []),
    ...(serviceCategories.length ? [{ url: href(extraServicesPath) }] : []),
    ...serviceCategories.map(({ id }) => ({ url: href(extraServicesCategoryHref(id)) })),
    ...(contacts.rulesSeo?.indexable !== false && hasGuestRules(contacts.guestInformation) ? [{ url: href(guestRulesHref) }] : []),
    ...((book.seo?.indexable ?? book.indexable)
      ? [
          {
            url: siteUrl.origin,
            changeFrequency: "weekly" as const,
            priority: 1,
          },
        ]
      : []),
    ...sectionIds
      .filter((_, index) => pages[index].seo?.indexable ?? pages[index].indexable)
      .map((id) => ({ url: href("/" + id) })),
    ...((lodging.seo?.indexable ?? lodging.indexable) ? lodging.items.flatMap((item) =>
      item.room && item.seo?.indexable !== false && isPublishedAccommodation(item)
        ? [{ url: href(accommodationHref(item.room)) }] : []) : []),
    ...sectionIds.flatMap((section, index) =>
      isObjectGuideSection(section) && (pages[index].seo?.indexable ?? pages[index].indexable)
        ? pages[index].items.filter(({ visible, seo }) => visible && seo?.indexable !== false).map(({ id }) =>
            ({ url: href(guideObjectHref(section, id)) }))
        : []),
  ];
  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}
