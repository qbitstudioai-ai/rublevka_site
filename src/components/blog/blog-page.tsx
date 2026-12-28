import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { GuideFooter, GuideHeader, GuidePageHeading } from "@/components/guide/guide-page";
import { MediaFrame } from "@/components/ui/media-frame";
import { blogAdminPath, blogExcerpt, blogPath, formatBlogReads } from "@/content/blog";
import { formattedBlogHeading } from "@/content/blog-headings";
import { miniAppHref } from "@/content/miniapp";
import { blogArticleData, blogContentDate, blogListData, blogPageData, isSampleNote } from "@/server/cms/blog-public";
import { cmsEnabled, contactLinks, publicContent } from "@/server/cms/public";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { privacyPreferenceCookie } from "@/server/privacy-preference";
import { allowsOptionalCookies } from "../../../events-original/lib/shared/privacy-preference";
import { BlogArticle, NoteDate } from "./note";
import { TrackBlogRead } from "./track-read";
import { JsonLd } from "../../../events-original/components/JsonLd";
import { complexRef, webPage } from "../../../events-original/lib/shared/published-metadata";
import { schemaImages } from "@/server/cms/published-schema";

async function BlogPage({
  children, index = false, mini = false, seasonalBanner = false,
}: { children: ReactNode; index?: boolean; mini?: boolean; seasonalBanner?: boolean }) {
  const contact = mini ? undefined : contactLinks(await publicContent("contacts"));
  return (
    <div className="guest-guide storybook guide-blog" data-section={index ? "blog" : undefined}
      data-seasonal-banner={seasonalBanner || undefined}>
      <a className="guide-skip" href="#guest-content">К содержанию</a>
      {!mini && <GuideHeader />}
      <main className="guide-body" id="guest-content">{children}</main>
      {!mini && <GuideFooter contact={contact} />}
    </div>
  );
}

export async function BlogIndex({ query, mini = false }: { query?: string; mini?: boolean }) {
  const [{ settings, banner, seasonal }, { notes, assets, more, page }] = await Promise.all([blogPageData(), blogListData(query)]);
  const base = mini ? miniAppHref(blogPath) : blogPath;
  return (
    <BlogPage index mini={mini} seasonalBanner={seasonal}>
      <GuidePageHeading page={{ heading: settings.heading, caption: "" }}
        photo={banner} lodging={false} intro={settings.subtitle} displayTitle={formattedBlogHeading(settings.heading)}
        photoSizes={seasonal ? "(max-width: 760px) 100vw, 60vw" : undefined}
        banner={{ heading: settings.heading, subtitle: settings.subtitle }} />
      <div className="guide-divider" aria-hidden="true" />
      <div className="guide-editorial guide-section-intro">
        <div className="guide-section-copy"><p>{settings.intro}</p></div>
      </div>
      <section className="guide-details guide-details--after-divider blog-feed" aria-label="Записки">
        {!mini && <div className="blog-toolbar">
          <Link className="guide-action" href={blogAdminPath + "/new"}>Новая запись</Link>
        </div>}
        {notes.length > 0 ? <div className="guide-objects blog-notes">{notes.map(({ id, slug, content, publishedAt, readCount }) => {
          const cover = content.cover && assets[content.cover.id];
          return <article className="guide-object blog-card" data-photo={Boolean(cover)} key={id}>
            {cover && <MediaFrame asset={{ ...cover, alt: content.cover!.alt }} sizes="(max-width: 760px) 90vw, (max-width: 1200px) 35vw, 25rem" />}
            <div className="guide-object-copy">
              <div className="blog-card-meta">
                {publishedAt && <NoteDate date={publishedAt} />}
                <span className="blog-read-count">{formatBlogReads(readCount)}</span>
              </div>
              <h2 aria-label={content.title}>{formattedBlogHeading(content.title)}</h2>
              <p>{blogExcerpt(content)}</p>
              <div className="guide-divider" aria-hidden="true" />
              <Link className="guide-action lodging-more" href={base + "/" + slug}
                aria-label={"Читать подробнее: " + content.title}>Читать подробнее</Link>
            </div>
          </article>;
        })}</div> : <p className="guide-editorial blog-empty">{settings.empty}</p>}
        {(page > 1 || more) && <nav className="blog-neighbours" aria-label="Страницы блога">
          {page > 1 && <Link rel="prev" href={page === 2 ? base : base + "?page=" + (page - 1)}>← Новее</Link>}
          {more && <Link rel="next" href={base + "?page=" + (page + 1)}>Раньше →</Link>}
        </nav>}
      </section>
      {!mini && isIndexingEnabled && cmsEnabled() && (settings.seo?.indexable ?? settings.indexable) && page === 1 &&
        <JsonLd nodes={[{
          ...webPage(getSiteUrl(), blogPath, "CollectionPage", settings.heading, settings.description),
          mainEntity: {
            "@type": "Blog", "@id": new URL(blogPath + "#blog", getSiteUrl()).href,
            name: settings.heading, description: settings.description, inLanguage: "ru-RU",
            url: new URL(blogPath, getSiteUrl()).href, image: schemaImages([banner]), publisher: complexRef(getSiteUrl()),
          },
        }]} />}
    </BlogPage>
  );
}

export async function BlogDetail({ slug, mini = false }: { slug: string; mini?: boolean }) {
  const [{ note, assets, coverImage, signature, older, newer }, cookieStore] = await Promise.all([
    blogArticleData(slug), cookies(),
  ]);
  const allowReadTracking = allowsOptionalCookies(cookieStore.get(privacyPreferenceCookie)?.value);
  const base = mini ? miniAppHref(blogPath) : blogPath;
  const structured = !mini && isIndexingEnabled && note.content.indexable && !isSampleNote(note.content);
  const modified = structured ? await blogContentDate(note.id) : null;
  const images = structured ? schemaImages([coverImage]) : [];
  return (
    <BlogPage mini={mini}>
      {allowReadTracking && <TrackBlogRead slug={note.slug} />}
      <div className="blog-reading">
        <Link className="back-to-book" href={base}>← Все записки</Link>
        <BlogArticle content={note.content} displayTitle={formattedBlogHeading(note.content.title)} date={note.publishedAt} signature={signature} assets={assets} mini={mini} />
        {(older || newer) && <nav className="blog-neighbours" aria-label="Соседние записки">
          {older && <Link rel="prev" href={base + "/" + older.slug}>
            <span>← Предыдущая записка</span><strong>{older.title}</strong>
          </Link>}
          {newer && <Link rel="next" href={base + "/" + newer.slug}>
            <span>Следующая записка →</span><strong>{newer.title}</strong>
          </Link>}
        </nav>}
      </div>
      {structured && <JsonLd nodes={[{
        ...webPage(getSiteUrl(), blogPath + "/" + slug, "WebPage", note.content.title, blogExcerpt(note.content)),
        mainEntity: {
          "@type": "BlogPosting", "@id": new URL(blogPath + "/" + slug + "#post", getSiteUrl()).href,
          headline: note.content.title, description: blogExcerpt(note.content), inLanguage: "ru-RU",
          datePublished: note.publishedAt?.toISOString(), dateModified: modified?.toISOString(),
          url: new URL(blogPath + "/" + slug, getSiteUrl()).href, publisher: complexRef(getSiteUrl()),
          isPartOf: { "@id": new URL(blogPath + "#blog", getSiteUrl()).href },
          image: images.length ? images : undefined,
        },
      }]} />}
    </BlogPage>
  );
}
