import Link from "next/link";
import { bookingHref, publicNavigation } from "@/content/public-nav";
import { miniAppHref } from "@/content/miniapp";
import { blogPath, blogTitle } from "@/content/blog";
import { catalogAsset, catalogFor, publicContent } from "@/server/cms/public";
import { MediaFrame } from "@/components/ui/media-frame";
import { partnersPath, partnersTitle } from "@/server/cms/partners";
import { privacyLinks } from "../../../events-original/lib/shared/privacy-links";

export async function MiniAppHome() {
  const [book, media] = await Promise.all([publicContent("book"), publicContent("media")]);
  const first = book.chapters.find((chapter) => chapter.layout === "opening");
  const opening = first?.layout === "opening" ? first : undefined;
  return (
    <main className="mini-home">
      <header className="mini-cover">
        {opening?.photo && <MediaFrame asset={catalogAsset(catalogFor(media.items), opening.photo)} sizes="(max-width: 720px) 100vw, 720px" eager />}
        <div>
          <h1>{opening?.title ?? book.title}</h1>
          {opening?.text && <p>{opening.text}</p>}
          <Link className="mini-primary" href={miniAppHref(bookingHref)}>Выбрать даты</Link>
        </div>
      </header>
      <nav className="mini-directory" aria-label="Разделы комплекса">
        {publicNavigation.filter(({ id }) => id !== "karta" && id !== "meropriyatiya").map(({ id, href, label }) => (
          <Link key={id} href={miniAppHref(href)} prefetch={false}>{label}<span aria-hidden="true">→</span></Link>
        ))}
        <Link href={miniAppHref(blogPath)}>{blogTitle}<span aria-hidden="true">→</span></Link>
        <Link href={miniAppHref(partnersPath)}>{partnersTitle}<span aria-hidden="true">→</span></Link>
      </nav>
      <footer className="mini-legal-links">
        {privacyLinks.map(({ href, label }) => <Link key={href} href={miniAppHref(href)}>{label}</Link>)}
      </footer>
    </main>
  );
}
