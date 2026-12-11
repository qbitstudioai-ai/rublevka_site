import assert from "node:assert/strict";
import { test } from "node:test";
import { blogExcerpt, blogSlug, formatBlogReads, safeBlogLink } from "./blog";
import { formattedBlogHeading } from "./blog-headings";

test("read counters use the Russian plural for each count", () => {
  assert.equal(formatBlogReads(0), "0 прочтений");
  assert.equal(formatBlogReads(1), "1 прочтение");
  assert.equal(formatBlogReads(2), "2 прочтения");
  assert.equal(formatBlogReads(11), "11 прочтений");
  assert.equal(formatBlogReads(21), "21 прочтение");
});

test("blog links accept relative site paths and web URLs", () => {
  assert.equal(safeBlogLink("/blog"), "/blog");
  assert.equal(safeBlogLink("https://example.com/a"), "https://example.com/a");
  for (const value of ["//example.com", "/\\example.com", "JaVaScRiPt:alert(1)", "https://x:y@example.com/", "data:text/html,hello", "/\texample.com"]) {
    assert.equal(safeBlogLink(value), undefined);
  }
});

test("Russian headings offer word breaks at syllable boundaries while preserving their wording", () => {
  const plain = "Записки о маленьких радостях";
  const formatted = formattedBlogHeading(plain);
  assert.equal(formatted.replace(/\u00ad/gu, ""), plain);
  assert.match(formatted, /ма\u00adлень\u00adких/u);
});

test("note slugs transliterate and excerpts preserve complete words", () => {
  assert.equal(blogSlug("Когда засыпает дубовая роща"), "kogda-zasypaet-dubovaya-roshcha");
  assert.equal(blogExcerpt({ announcement: "", blocks: [{ kind: "paragraph", text: [{ text: "Слово ".repeat(100) }] }] }).endsWith("Слово…"), true);
});
