import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { blogBanner, blogExcerpt, blogPath, blogPhotos, blogTitle, resolveBlogBanner } from "@/content/blog";
import { getCurrentSeason, getSeasonBlogBanner } from "../../../events-original/lib/shared/season-assets";
import { isIndexingEnabled } from "@/server/site-url";
import { blogMediaCatalog, blogNeighbours, publicBlogNote, publicBlogPage } from "./blog";
import { catalogFor, cmsEnabled, publicContent } from "./public";

export const blogPageData = cache(async () => {
  const [settings, media] = await Promise.all([publicContent("blog"), publicContent("media")]);
  const catalog = { ...catalogFor(media.items), [blogBanner.id]: blogBanner };
  const seasonalBanner = getSeasonBlogBanner(getCurrentSeason().season);
  return { settings, catalog, ...resolveBlogBanner(settings.photo, catalog, seasonalBanner) };
});

export async function blogListData(query: unknown) {
  if (query !== undefined && (typeof query !== "string" || !/^[1-9][0-9]{0,5}$/u.test(query))) notFound();
  const page = Number(query ?? 1);
  const { notes, more } = cmsEnabled() ? await publicBlogPage(page) : { notes: [], more: false };
  if (page !== 1 && !notes.length) notFound();
  const assets = await blogMediaCatalog(notes.flatMap(({ content }) => content.cover ? [content.cover.id] : []));
  return { page, notes, more, assets };
}

export const liveNote = cache(async (slug: string) => {
  const note = cmsEnabled() ? await publicBlogNote(slug) : null;
  if (!note) notFound();
  const assets = await blogMediaCatalog(blogPhotos(note.content).map(({ id }) => id));
  return { note, assets };
});

export async function blogArticleData(slug: string) {
  const [{ note, assets }, { settings }] = await Promise.all([liveNote(slug), blogPageData()]);
  return { note, assets, signature: settings.signature, ...await blogNeighbours(note) };
}

export async function blogIndexMetadata(query?: string, mini = false): Promise<Metadata> {
  const { settings, banner } = await blogPageData();
  const images = [{ url: banner.src, width: banner.width, height: banner.height, alt: banner.alt }];
  if (mini) return { title: blogTitle, openGraph: { images } };
  const page = query && Number(query) > 1 ? Number(query) : 1;
  const canonical = page > 1 ? blogPath + "?page=" + page : blogPath;
  const title = page > 1 ? settings.title + " · страница " + page : settings.title;
  return {
    title, description: settings.description, alternates: { canonical },
    robots: { index: cmsEnabled() && isIndexingEnabled && settings.indexable && page === 1, follow: isIndexingEnabled },
    openGraph: { type: "website", title, description: settings.description, url: canonical,
      images },
  };
}

export async function blogNoteMetadata(slug: string, mini = false): Promise<Metadata> {
  const { note, assets } = await liveNote(slug);
  const { content } = note;
  const { settings, catalog } = await blogPageData();
  const image = (content.cover && assets[content.cover.id]) || resolveBlogBanner(settings.photo, catalog).banner;
  const title = content.seoTitle || content.title;
  const description = content.seoDescription || blogExcerpt(content);
  const canonical = blogPath + "/" + note.slug;
  return {
    title, description, alternates: { canonical },
    robots: { index: !mini && isIndexingEnabled && content.indexable, follow: !mini && isIndexingEnabled },
    openGraph: { type: "article", title, description, url: canonical,
      publishedTime: note.publishedAt?.toISOString(),
      images: [{ url: image.src, width: image.width, height: image.height, alt: content.cover?.alt || image.alt }] },
  };
}
