import type { MetadataRoute } from "next";

import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { guestRulesHref, hasGuestRules } from "@/content/guest-rules";
import { indexableBlogNotes } from "@/server/cms/blog";
import { blogPath } from "@/content/blog";
import { cmsEnabled, publicContent } from "@/server/cms/public";
import { guideObjectHref, isObjectGuideSection, sectionIds } from "@/content/sections";
import { accommodationHref } from "@/content/stay-request";
import { partnersPath } from "@/server/cms/partners";
import { isPublishedAccommodation } from "@/server/cms/model";
import { privacyLinks } from "../../events-original/lib/shared/privacy-links";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexingEnabled) {
    return [];
  }

  const [book, contacts, partners, ...pages] = await Promise.all([
    publicContent("book"),
    publicContent("contacts"),
    publicContent("partnery"),
    ...sectionIds.map((id) => publicContent(id)),
  ]);
  const [blog, notes] = cmsEnabled()
    ? await Promise.all([publicContent("blog"), indexableBlogNotes()])
    : [null, []] as const;
  const lodging = pages[sectionIds.indexOf("prozhivanie")];
  return [
    { url: new URL("/karta", getSiteUrl()).href },
    ...(blog?.indexable ? [{ url: new URL(blogPath, getSiteUrl()).href }] : []),
    ...notes.map(({ slug, publishedAt }) => ({
      url: new URL(blogPath + "/" + slug, getSiteUrl()).href,
      ...(publishedAt ? { lastModified: publishedAt } : {}),
    })),
    ...(partners.indexable ? [{ url: new URL(partnersPath, getSiteUrl()).href }] : []),
    ...(hasGuestRules(contacts.guestInformation) ? [{ url: new URL(guestRulesHref, getSiteUrl()).href }] : []),
    ...privacyLinks.map(({ href }) => ({ url: new URL(href, getSiteUrl()).href })),
    ...(book.indexable
      ? [
          {
            url: getSiteUrl().toString(),
            changeFrequency: "weekly" as const,
            priority: 1,
          },
        ]
      : []),
    ...sectionIds
      .filter((_, index) => pages[index].indexable)
      .map((id) => ({ url: new URL("/" + id, getSiteUrl()).href })),
    ...(lodging.indexable ? lodging.items.flatMap((item) =>
      item.room && item.seo?.indexable !== false && isPublishedAccommodation(item)
        ? [{ url: new URL(accommodationHref(item.room), getSiteUrl()).href }] : []) : []),
    ...sectionIds.flatMap((section, index) =>
      isObjectGuideSection(section) && pages[index].indexable
        ? pages[index].items.filter(({ visible }) => visible).map(({ id }) =>
            ({ url: new URL(guideObjectHref(section, id), getSiteUrl()).href }))
        : []),
  ];
}
