import { publicContent, catalogAsset, catalogFor } from "@/server/cms/public";
import { StoryBook } from "../book/story-book";
import { BookReading } from "../book/book-reading";
import { StaticPublicNavigation } from "../../../events-original/components/StaticPublicNavigation";

export async function HomeStory() {
  const [{ chapters }, media] = await Promise.all([
    publicContent("book"),
    publicContent("media"),
  ]);
  const catalog = catalogFor(media.items);
  const publishedChapters = chapters.map((chapter) =>
    chapter.layout === "manifesto" || !chapter.photo
      ? chapter
      : { ...chapter, image: catalogAsset(catalog, chapter.photo) },
  );
  return (
    <>
      <StoryBook chapters={publishedChapters} />
      <BookReading chapters={publishedChapters} />
      <StaticPublicNavigation />
    </>
  );
}
