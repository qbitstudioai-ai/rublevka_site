import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { chapters } from "@/content/home";
import { resolveMedia } from "@/content/media";
import { BookCover } from "./book-cover";
import { BookPage } from "./book-page";
import { BookReading } from "./book-reading";

test("the closed cover presents the exact Rublevka invitation", () => {
  const markup = renderToStaticMarkup(
    <BookCover entry="closed" open={() => {}} opened={() => {}} prepare={() => {}} />,
  );
  const visibleText = markup.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

  assert.match(markup, /data-entry="closed"/);
  assert.equal((markup.match(/<h1(?:\s|>)/g) ?? []).length, 1);
  assert.match(visibleText, /Загородный комплекс «Рублевка»/);
  assert.match(markup, /Уехать от городского шума, чтобы отдохнуть душой\./);
  assert.match(markup, /Окунуться в волшебство загородного отдыха/);
});

test("the no-script edition publishes the supplied chapters, heading and HTML links", () => {
  const [opening, ...rest] = chapters;
  const markup = renderToStaticMarkup(
    <BookReading chapters={[{ ...opening, title: "Заголовок из публикации" }, ...rest]} />,
  );
  assert.match(markup, /^<noscript><style>\.library\[data-entry\] \{ display: none; \}<\/style><main\b/);
  assert.match(markup, /<h1[^>]*>Заголовок из публикации<\/h1>/);
  assert.equal((markup.match(/<h1(?:\s|>)/g) ?? []).length, 1);
  assert.equal((markup.match(/<h2(?:\s|>)/g) ?? []).length, chapters.length - 1);
  for (const chapter of chapters) assert.ok(markup.includes(`href="#${chapter.id}"`));
  assert.match(markup, /href="\/bronirovanie"/);
  assert.match(markup, /href="\/meropriyatiya"/);
  assert.doesNotMatch(markup, /<button\b|\binert\b/);
});

test("the fourth leaf labels the lower page-turn buttons", () => {
  const chapter = chapters[3];
  assert.equal(chapter.layout, "closing");
  if (chapter.layout !== "closing") return;

  const markup = renderToStaticMarkup(
    <BookPage
      chapter={{ ...chapter, image: resolveMedia(chapter.photo) }}
      index={3}
      count={chapters.length}
      active
      departing={false}
      select={() => {}}
    />,
  );

  assert.match(markup, /<button[^>]*>Назад<\/button>/);
  assert.match(markup, /<button[^>]*>Вперед<\/button>/);
});
