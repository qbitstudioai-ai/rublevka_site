import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { imageSize } from "image-size";
import { blogBanner, resolveBlogBanner } from "./blog";
import { seasons } from "../../events-original/lib/shared/season";
import { getSeasonBlogBanner } from "../../events-original/lib/shared/season-assets";

test("uses the registered full-width blog image and its real size in each season", () => {
  for (const season of seasons) {
    const asset = getSeasonBlogBanner(season);
    assert.ok(asset);
    assert.equal(asset.src, `/art/seasons/${season}/blog-banner.webp`);
    const dimensions = imageSize(readFileSync("public" + asset.src));
    assert.equal(asset.width, dimensions.width);
    assert.equal(asset.height, dimensions.height);
    assert.deepEqual(resolveBlogBanner("", {}, asset), { banner: asset, seasonal: true });
  }
});

test("an explicit published banner wins and an unavailable choice falls back", () => {
  const seasonal = getSeasonBlogBanner("winter");
  const ownerPhoto = { ...blogBanner, id: "owner-choice", src: "/cms-media/owner-choice.webp" };
  const catalog = { [ownerPhoto.id]: ownerPhoto, [blogBanner.id]: blogBanner };
  assert.deepEqual(resolveBlogBanner(ownerPhoto.id, catalog, seasonal), { banner: ownerPhoto, seasonal: false });
  assert.deepEqual(resolveBlogBanner(blogBanner.id, catalog, seasonal), { banner: blogBanner, seasonal: false });
  assert.deepEqual(resolveBlogBanner("missing", catalog, seasonal), { banner: seasonal, seasonal: true });
  assert.deepEqual(resolveBlogBanner("", catalog), { banner: blogBanner, seasonal: false });
});
