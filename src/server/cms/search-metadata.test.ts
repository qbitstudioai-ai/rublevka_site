import assert from "node:assert/strict";
import { test } from "node:test";
import { searchMetadata } from "../../../events-original/lib/shared/search-metadata";

test("metadata preserves grammatical brand forms without repeating the suffix", () => {
  for (const [title, expected] of [
    ["Рублёвка — Рублевка", "Рублевка"],
    ["Фотографии «Рублёвки» — Рублевка", "Фотографии «Рублевки»"],
    ["Рублёвка — карта Рублевки", "карта Рублевки"],
    ["  Банкетные   залы  ", "Банкетные залы — Рублевка"],
  ]) {
    assert.equal(searchMetadata(undefined, { title }).title, expected);
  }
});

test("empty or markup-only overrides fall back to non-empty plain text", () => {
  assert.deepEqual(searchMetadata({ title: " <b> </b>", description: "<script>ignored</script>" }, {
    title: "Карта", description: "Дома &amp; залы&nbsp;на карте.",
  }), { title: "Карта — Рублевка", description: "Дома & залы на карте." });
  assert.ok(searchMetadata({ description: "а".repeat(200) }, { title: "Карта" }).description);
});

test("descriptions use published words and truncate only at a word boundary", () => {
  const long = Array.from({ length: 60 }, () => "иллюстрация").join(" ");
  const { description } = searchMetadata({ description: "<p>" + long + "</p>" }, { title: "Галерея" });
  assert.ok(description.length <= 160);
  assert.match(description, /^(?:иллюстрация )*иллюстрация…$/u);
});
