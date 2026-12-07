import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { siteDefaults } from "@/server/cms/defaults";
import { GuideFields } from "./content-fields";

test("banquet and bath editors expose object descriptions and galleries", () => {
  for (const section of ["banketnye-zaly", "banya", "besedki"] as const) {
    const value = siteDefaults[section];
    const html = renderToStaticMarkup(
      <GuideFields section={section} value={value} change={() => {}}
        items={siteDefaults.media.items} draftMedia={[]} uploadPhoto={async () => ""} />,
    );
    const count = section === "besedki" ? 0 : value.items.length;
    assert.equal([...html.matchAll(/Подробное публичное описание/g)].length, count, section);
    assert.equal([...html.matchAll(/Фотогалерея объекта/g)].length, count, section);
    assert.match(html, /Фотография объекта/);
  }
});
