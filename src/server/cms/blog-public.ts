import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { blogBanner, blogExcerpt, blogPath, blogPhotos, blogTitle, resolveBlogBanner, type BlogContent } from "@/content/blog";
import { getCurrentSeason } from "./season";
import { getSeasonBlogBanner } from "../../../events-original/lib/shared/season-assets";
import { pageSearchMetadata } from "./search-metadata";
import { blogMediaCatalog, blogNeighbours, publicBlogNote, publicBlogPage, publishedBlogContentDate } from "./blog";
import { catalogFor, cmsEnabled, publicContent } from "./public";

export const blogPageData = cache(async () => {
  const [settings, media, season] = await Promise.all([publicContent("blog"), publicContent("media"), getCurrentSeason()]);
  const catalog = { ...catalogFor(media.items), [blogBanner.id]: blogBanner };
  const seasonalBanner = getSeasonBlogBanner(season.season);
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
  const cover = note.content.cover;
  const image = cover && assets[cover.id];
  const coverImage = cover && image ? { ...image, alt: cover.alt || image.alt } : undefined;
  return { note, assets, coverImage };
});

export async function blogArticleData(slug: string) {
  const [{ note, assets, coverImage }, { settings }] = await Promise.all([liveNote(slug), blogPageData()]);
  return { note, assets, coverImage, signature: settings.signature, ...await blogNeighbours(note) };
}

export async function blogIndexMetadata(query?: string, mini = false): Promise<Metadata> {
  const { settings, banner } = await blogPageData();
  const images = [{ url: banner.src, width: banner.width, height: banner.height, alt: banner.alt }];
  if (mini) return { title: blogTitle, openGraph: { images } };
  const page = query && Number(query) > 1 ? Number(query) : 1;
  const canonical = page > 1 ? blogPath + "?page=" + page : blogPath;
  const title = page > 1 ? settings.title + " · страница " + page : settings.title;
  return pageSearchMetadata(canonical, {
      ...settings.seo, title: settings.seo?.title && page > 1 ? settings.seo.title + " · " + page : settings.seo?.title,
    }, { title, description: settings.description }, cmsEnabled() && page === 1 && (settings.seo?.indexable ?? settings.indexable), banner);
}

export function isSampleNote({ blocks }: Pick<BlogContent, "blocks">) {
  // The original editorial placeholder can have an announcement and test photos.
  return blogExcerpt({ blocks, announcement: "" }).toLowerCase() === "текст записки";
}
export const blogContentDate = cache(publishedBlogContentDate);

export async function blogNoteMetadata(slug: string, mini = false): Promise<Metadata> {
  const { note, coverImage } = await liveNote(slug);
  const { content } = note;
  const { banner } = await blogPageData();
  const image = coverImage ?? { ...banner, alt: content.cover?.alt || banner.alt };
  const title = content.seoTitle || content.title;
  const description = content.seoDescription || blogExcerpt(content);
  const canonical = blogPath + "/" + note.slug;
  if (!mini) {
    const sample = isSampleNote(content);
    const modified = !sample && content.indexable ? await blogContentDate(note.id) : null;
    return pageSearchMetadata(canonical, { title: content.seoTitle, description: content.seoDescription },
      { title: content.title, description: blogExcerpt(content) }, content.indexable,
      sample ? banner : image,
      { publishedTime: sample ? undefined : note.publishedAt?.toISOString(), modifiedTime: modified?.toISOString() });
  }
  return {
    title, description, alternates: { canonical }, robots: { index: false, follow: false },
    openGraph: { type: "article", title, description, url: canonical,
      publishedTime: note.publishedAt?.toISOString(),
      images: [{ url: image.src, width: image.width, height: image.height, alt: image.alt }] },
  };
}
