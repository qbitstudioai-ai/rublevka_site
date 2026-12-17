import { getImageProps } from "next/image";
import { publicContent, catalogAsset, catalogFor } from "@/server/cms/public";
import { StoryBook } from "../book/story-book";
import { BookReading } from "../book/book-reading";
import { StaticPublicNavigation } from "../../../events-original/components/StaticPublicNavigation";
import { getSeasonCover } from "../../../events-original/lib/shared/season-assets";
import { getCurrentSeason } from "@/server/cms/season";

export async function HomeStory() {
  const [{ chapters }, media, { season }] = await Promise.all([
    publicContent("book"),
    publicContent("media"),
    getCurrentSeason(),
  ]);
  const catalog = catalogFor(media.items);
  const publishedChapters = chapters.map((chapter) =>
    chapter.layout === "manifesto" || !chapter.photo
      ? chapter
      : { ...chapter, image: catalogAsset(catalog, chapter.photo) },
  );
  const cover = getSeasonCover(season);
  const { props } = getImageProps({ src: cover, width: 828, height: 545, alt: "", quality: 82 });
  const mobileCover = props.srcSet?.split(" ", 1)[0] ?? cover;
  const mobileCoverMedia = "(max-width: 760px) and (max-resolution: 2dppx)";
  return (
    <>
      <link rel="preload" as="image" href={cover} media={`not all and ${mobileCoverMedia}`} fetchPriority="high" />
      <link rel="preload" as="image" href={mobileCover} media={mobileCoverMedia} fetchPriority="high" />
      <StoryBook chapters={publishedChapters} mobileCover={mobileCover} />
      <BookReading chapters={publishedChapters} />
      <StaticPublicNavigation />
    </>
  );
}
