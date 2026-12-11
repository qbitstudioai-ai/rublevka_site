import assert from "node:assert/strict";
import test from "node:test";
import {
  getSeasonSelection,
  readSeasonSettings,
  seasons,
} from "../../events-original/lib/shared/season";
import { seasonArtworkVariables } from "../../events-original/lib/shared/season-assets";

test("auto changes seasons at midnight in Volgograd", () => {
  const boundaries = [
    ["03", "winter", "spring"],
    ["06", "spring", "summer"],
    ["09", "summer", "autumn"],
    ["12", "autumn", "winter"],
  ] as const;

  for (const [month, previous, next] of boundaries) {
    const boundary = Date.parse(`2026-${month}-01T00:00:00+03:00`);
    assert.deepEqual(getSeasonSelection({ mode: "auto" }, new Date(boundary - 1)), {
      mode: "auto", season: previous,
    });
    assert.deepEqual(getSeasonSelection({ mode: "auto" }, new Date(boundary)), {
      mode: "auto", season: next,
    });
  }
});

test("manual accepts all four seasons and invalid settings fall back to auto", () => {
  for (const season of seasons) {
    const settings = readSeasonSettings({ SITE_SEASON_MODE: "manual", SITE_SEASON: season });
    assert.deepEqual(getSeasonSelection(settings), { mode: "manual", season });
  }
  assert.deepEqual(readSeasonSettings({ SITE_SEASON_MODE: "manual", SITE_SEASON: "constructor" }), { mode: "auto" });
  assert.deepEqual(readSeasonSettings({ SITE_SEASON_MODE: "other", SITE_SEASON: "winter" }), { mode: "auto" });
  assert.deepEqual(readSeasonSettings({ SITE_SEASON: "winter" }), { mode: "auto" });
});

test("a valid preview takes precedence in development only", () => {
  const env = { SITE_SEASON_MODE: "manual", SITE_SEASON: "summer", SITE_SEASON_PREVIEW: "winter" };
  assert.deepEqual(getSeasonSelection(readSeasonSettings({ ...env, NODE_ENV: "development" })), {
    mode: "preview", season: "winter",
  });
  for (const NODE_ENV of ["production", "test", undefined]) {
    assert.deepEqual(readSeasonSettings({ ...env, NODE_ENV }), { mode: "manual", season: "summer" });
  }
  assert.deepEqual(readSeasonSettings({ ...env, NODE_ENV: "development", SITE_SEASON_PREVIEW: "invalid" }), {
    mode: "manual", season: "summer",
  });
});

test("styles include only declared artwork for the requested surface", () => {
  assert.deepEqual(seasonArtworkVariables("winter", "site", {
    site: ["book-cover", "section-banner"],
    events: ["section-decoration"],
  }), {
    "--season-book-cover": 'url("/art/seasons/winter/book-cover.webp")',
    "--season-section-banner": 'url("/art/seasons/winter/section-banner.webp")',
  });
  assert.deepEqual(seasonArtworkVariables("spring", "events", { events: ["section-banner"] }), {
    "--season-section-banner": 'url("/meropriyatiya/art/seasons/spring/section-banner.webp")',
  });
  assert.deepEqual(seasonArtworkVariables("autumn", "site"), {});
});

test("only winter registers the book-cover artwork slot", () => {
  for (const season of seasons) {
    const expected = season === "winter" ? 'url("/art/seasons/winter/book-cover.webp")' : undefined;
    assert.equal(seasonArtworkVariables(season, "site")["--season-book-cover"], expected);
    assert.equal(seasonArtworkVariables(season, "events")["--season-book-cover"], undefined);
  }
});
