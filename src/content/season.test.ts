import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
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
  assert.deepEqual(seasonArtworkVariables("autumn", "site", {}), {});
});

test("only the three seasonal covers override the original book outside preview", () => {
  for (const season of seasons) {
    const expected = season === "autumn" ? undefined : `url("/art/seasons/${season}/book-cover.webp")`;
    const site = seasonArtworkVariables(season, "site");
    assert.equal(site["--season-book-cover"], expected);
    assert.equal(site["--season-book-spread"], undefined);
    assert.equal(site["--season-book-folio"], undefined);
    assert.equal(seasonArtworkVariables(season, "events")["--season-book-cover"], undefined);
  }
});

test("seasonal section artwork resolves to files served by each application", () => {
  for (const season of seasons) {
    for (const surface of ["site", "events"] as const) {
      const style = seasonArtworkVariables(season, surface);
      const mount = surface === "events" ? "/meropriyatiya" : "";
      const publicDir = surface === "events" ? "events-original/public" : "public";
      const directory = `/art/seasons/${season}`;
      assert.equal(style["--season-section-background"], `url("${mount}${directory}/section-background.webp")`);
      assert.equal(style["--season-section-decoration"], season === "autumn"
        ? undefined
        : `url("${mount}${directory}/section-decoration.webp")`);
      assert.equal(style["--season-section-banner"], undefined);
      assert.equal(style["--season-map-layer"], undefined);

      for (const value of Object.values(style)) {
        const url = /^url\("([^"]+)"\)$/.exec(String(value))?.[1];
        assert.ok(url && url.startsWith(mount + directory + "/"), String(value));
        assert.ok(existsSync(publicDir + url.slice(mount.length)), url);
      }
    }
  }
});
