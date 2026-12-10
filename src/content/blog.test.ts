import assert from "node:assert/strict";
import { test } from "node:test";
import { blogNotes, findBlogNote } from "./blog";

test("demo notes stay out of the default and empty blog", () => {
  assert.deepEqual(blogNotes(undefined), []);
  assert.deepEqual(blogNotes("empty"), []);
  assert.equal(findBlogNote("kogda-zasypaet-dubovaya-roshcha", []), undefined);
});

test("the demo includes photo and no-photo variants in newest-first order", () => {
  const notes = blogNotes("demo");
  assert.equal(notes.length, 5);
  assert.equal(new Set(notes.map(({ slug }) => slug)).size, notes.length);
  assert.deepEqual(notes.map(({ date }) => date), notes.map(({ date }) => date).sort().reverse());
  assert.ok([0, 1, 2].every((count) => notes.some(({ photos }) => photos.length === count)));
});

test("individual notes link to adjacent notes and omit missing neighbours", () => {
  const notes = blogNotes("demo");
  const first = findBlogNote(notes[0].slug, notes);
  const last = findBlogNote(notes.at(-1)!.slug, notes);
  assert.equal(first?.newer, undefined);
  assert.equal(first?.older, notes[1]);
  assert.equal(last?.older, undefined);
  assert.equal(last?.newer, notes.at(-2));
  assert.equal(findBlogNote("unknown", notes), undefined);
});
