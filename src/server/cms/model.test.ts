import assert from "node:assert/strict";
import test from "node:test";
import { siteDefaults } from "./defaults";
import { hasSiteKey, parseSiteData, photoReferences, CmsError } from "./model";

test("incomplete media identifies the photo and each missing editorial field", () => {
  const photo = { ...siteDefaults.media.items[0], name: "Большой зал", alt: "", description: " " };
  assert.throws(() => parseSiteData("media", { items: [photo] }), (error) =>
    error instanceof CmsError && ["Большой зал", "Alt-текст", "Описание фотографии"].every(
      (field) => error.message.includes(field),
    ));
  const original = siteDefaults.media.items[0];
  assert.throws(() => parseSiteData("media", { items: [original, original] }), /№2.*идентификатор.*№1/u);
});

test("all current static content can be imported into the CMS", () => {
  for (const [key, value] of Object.entries(siteDefaults)) {
    assert(hasSiteKey(key));
    assert.deepEqual(parseSiteData(key, value), value);
  }
});

test("short banner copy survives CMS validation without replacing the existing title or descriptions", () => {
  const legacy = { ...siteDefaults["banketnye-zaly"], body: "Подробное описание владельца." };
  const banner = { heading: "Праздник среди дубов", subtitle: "Тёплые встречи в любое время года" };
  assert.deepEqual(parseSiteData("banketnye-zaly", legacy), legacy);
  assert.deepEqual(parseSiteData("banketnye-zaly", { ...legacy, banner }), { ...legacy, banner });
  assert.throws(() => parseSiteData("banketnye-zaly", {
    ...legacy, banner: { ...banner, subtitle: "А".repeat(57) },
  }), CmsError);
});

test("lodging keeps its separate main photo, public description and ordered gallery", () => {
  const guide = structuredClone(siteDefaults.prozhivanie);
  const room = guide.items[0];
  const previous = room.description;
  Object.assign(room, {
    publicDescription: "Подробный текст владельца.\n\nВторой абзац.",
    gallery: ["woodland-path", "oak-forest"],
    assistantKnowledge: "Внутренняя справка",
  });
  const parsed = parseSiteData("prozhivanie", guide);
  assert.deepEqual(parsed.items[0], room);
  assert.equal(parsed.items[0].description, previous);
  assert.ok(photoReferences("prozhivanie", parsed).includes("woodland-path"));
  assert.ok(photoReferences("prozhivanie", parsed).includes("oak-forest"));
  Object.assign(room, { gallery: ["woodland-path", "woodland-path"] });
  assert.throws(() => parseSiteData("prozhivanie", guide), CmsError);
});

test("four-category lodging documents gain confirmed fields and both new cards without replacing owner content", () => {
  const legacy = structuredClone(siteDefaults.prozhivanie);
  legacy.items = legacy.items.slice(0, 4);
  for (const item of legacy.items) delete item.lodging;
  const edited = legacy.items[0];
  edited.name = "Название владельца";
  edited.description = "Описание владельца";
  edited.detail = "Условия владельца";
  edited.assistantKnowledge = "Сведения владельца для ассистента";
  edited.visible = false;
  edited.lodging = { capacity: 3, adults: 2, amenities: "Удобства владельца" };
  const original = structuredClone(legacy);

  const expanded = parseSiteData("prozhivanie", legacy);

  assert.deepEqual(legacy, original);
  assert.deepEqual(expanded.items.map(({ id }) => id), ["room", "cottage", "bedrooms", "family", "modular", "dom-banya"]);
  assert.deepEqual(expanded.items[0], { ...edited, lodging: {
    ...edited.lodging, standardCapacity: 2, maximumCapacity: 3, extraBeds: 1, extraBedPriceRub: 1500, unitCount: 4,
  } });
  assert.deepEqual(expanded.items[2].lodging, {
    standardCapacity: 4, maximumCapacity: 6, extraBeds: 2, extraBedPriceRub: 1500,
  });
  assert.deepEqual(expanded.items[4], {
    id: "modular", room: "modular", name: "Модульный дом", description: "", visible: false,
  });
  const first = expanded.items[0];
  const cleared = { ...expanded, items: [
    { ...first, lodging: { ...first.lodging, standardCapacity: undefined } }, ...expanded.items.slice(1),
  ] };
  assert.equal(parseSiteData("prozhivanie", cleared).items[0].lodging?.standardCapacity, undefined);
  expanded.items[4].visible = true;
  assert.equal(parseSiteData("prozhivanie", expanded).items[4].visible, true);
});

test("SEASON-05.2 lodging gains only a hidden house bath with confirmed maximum capacity", () => {
  const legacy = structuredClone(siteDefaults.prozhivanie);
  legacy.items.pop();
  legacy.items.reverse();
  Object.assign(legacy.items[0], {
    description: "Опубликованное описание владельца", assistantKnowledge: "Внутренняя справка",
    photo: "cottage", gallery: ["oak-forest"], visible: true,
  });
  const original = structuredClone(legacy);
  const expanded = parseSiteData("prozhivanie", legacy);
  assert.deepEqual(legacy, original);
  assert.deepEqual(expanded.items.slice(0, 5), original.items);
  const house = expanded.items[5];
  assert.deepEqual(house, {
    id: "dom-banya", room: "dom-banya", name: "Дом-баня", description: "", visible: false,
    lodging: { maximumCapacity: 10 },
  });
  assert.throws(() => parseSiteData("prozhivanie", legacy, { allowLegacyLodging: false }), CmsError);
  house.visible = true;
  assert.throws(() => parseSiteData("prozhivanie", expanded, { publishing: true }), /Для публикации дома-бани/u);
  Object.assign(house, { description: "Описание", photo: "cottage" });
  assert.deepEqual(parseSiteData("prozhivanie", expanded, { publishing: true }), expanded);
});

test("lodging writes validate adults, children and standard beds without invalidating older revisions", () => {
  const guide = structuredClone(siteDefaults.prozhivanie);
  const modular = guide.items.find(({ id }) => id === "modular")!;
  for (const lodging of [
    { standardCapacity: 2, maximumCapacity: 3, adults: 4 },
    { standardCapacity: 2, maximumCapacity: 3, adults: 2, children: 2 },
    { standardCapacity: 2, extraBeds: 1, children: 4 },
    { standardCapacity: 2, maximumCapacity: 4, beds: 3 },
    { maximumCapacity: 3, beds: 4 },
  ]) {
    modular.lodging = lodging;
    assert.deepEqual(parseSiteData("prozhivanie", guide).items.find(({ id }) => id === modular.id)?.lodging, lodging);
    assert.throws(() => parseSiteData("prozhivanie", guide, { validateLodgingCounts: true }), /Модульный дом/u);
  }
  modular.lodging = { standardCapacity: 2, maximumCapacity: 3, extraBeds: 1, adults: 2, children: 1, beds: 2 };
  assert.doesNotThrow(() => parseSiteData("prozhivanie", guide, { validateLodgingCounts: true }));
});

test("lodging validates capacity and optional numeric values", () => {
  const guide = structuredClone(siteDefaults.prozhivanie);
  const item = guide.items.find(({ id }) => id === "modular")!;
  for (const lodging of [
    { standardCapacity: 4, maximumCapacity: 3 },
    { standardCapacity: 4, maximumCapacity: 6, extraBeds: 1 },
    { maximumCapacity: 2, extraBeds: 2 },
    { extraBeds: 0, extraBedPriceRub: 1500 },
    { extraBedPriceRub: -1 },
    { unitCount: 1.5 },
  ]) {
    item.lodging = lodging;
    assert.throws(() => parseSiteData("prozhivanie", guide), /Модульный дом/u);
  }
  item.lodging = { children: 0, extraBeds: 0 };
  assert.deepEqual(parseSiteData("prozhivanie", guide).items.find(({ id }) => id === item.id)?.lodging, item.lodging);
});

test("legacy four-chapter books gain events second without losing edited content", () => {
  const legacy = structuredClone(siteDefaults.book);
  legacy.chapters.splice(1, 1);
  legacy.chapters.forEach((chapter, index) => {
    chapter.id = `chapter-${index + 1}`;
  });
  assert.deepEqual(legacy.chapters.map((chapter) => chapter.layout), [
    "opening", "index", "closing", "manifesto",
  ]);
  legacy.chapters[1].title = "Заголовок редактора";
  const original = structuredClone(legacy.chapters);

  const book = parseSiteData("book", legacy);

  assert.deepEqual(book.chapters.map((chapter) => chapter.layout), [
    "opening", "events", "index", "closing", "manifesto",
  ]);
  assert.deepEqual(book.chapters.map((chapter) => chapter.id), [
    "chapter-1", "chapter-2", "chapter-3", "chapter-4", "chapter-5",
  ]);
  assert.deepEqual(book.chapters[0], original[0]);
  assert.deepEqual({ ...book.chapters[2], id: "chapter-2" }, original[1]);
  assert.deepEqual({ ...book.chapters[3], id: "chapter-3" }, original[2]);
  assert.deepEqual({ ...book.chapters[4], id: "chapter-4" }, original[3]);
  assert.equal(photoReferences("book", book).length, 4);
});

test("only events can be published without a photo", () => {
  const book = structuredClone(siteDefaults.book) as { chapters: Array<Record<string, unknown>> };
  delete book.chapters[1].photo;

  const parsed = parseSiteData("book", book, { allowLegacyBook: false });
  assert.equal(parsed.chapters[1].layout, "events");
  assert.deepEqual(photoReferences("book", parsed), [
    "book-opening-house", "book-autumn-gazebo", "book-golden-grove",
  ]);

  delete book.chapters[0].photo;
  assert.throws(() => parseSiteData("book", book, { allowLegacyBook: false }), CmsError);
});

test("a book must contain all five ordered chapters after legacy migration", () => {
  const incomplete = structuredClone(siteDefaults.book);
  incomplete.chapters.pop();

  assert.throws(() => parseSiteData("book", incomplete), CmsError);
});

test("the manifesto requires its full copy and cannot take the place of another chapter", () => {
  const book = structuredClone(siteDefaults.book);
  const chapter = book.chapters[4];
  assert.ok(chapter?.layout === "manifesto");
  assert.throws(() => parseSiteData("book", {
    ...book,
    chapters: [...book.chapters.slice(0, 4), { ...chapter, subtitle: " " }],
  }), CmsError);
  assert.throws(() => parseSiteData("book", {
    ...book,
    chapters: [...book.chapters.slice(0, 4), { ...chapter, photo: "bath-detail" }],
  }), CmsError);
  [book.chapters[3], book.chapters[4]] = [chapter, book.chapters[3]];
  assert.throws(() => parseSiteData("book", book), CmsError);
});

test("stable room IDs, page SEO, book structure and media URLs are checked on the server", () => {
  const lodging = structuredClone(siteDefaults.prozhivanie);
  lodging.items[0].room = "family";
  assert.throws(() => parseSiteData("prozhivanie", lodging), CmsError);

  const seo = structuredClone(siteDefaults.kontakty);
  seo.title = " ";
  assert.throws(() => parseSiteData("kontakty", seo), CmsError);

  const book = structuredClone(siteDefaults.book);
  book.chapters[0].layout = "closing";
  assert.throws(() => parseSiteData("book", book), CmsError);

  const media = structuredClone(siteDefaults.media);
  media.items[0].src = "/api/admin";
  assert.throws(() => parseSiteData("media", media), CmsError);

  assert.equal(hasSiteKey("constructor"), false);
});

test("a built-in media identity may point to a validated CMS replacement", () => {
  const media = structuredClone(siteDefaults.media);
  const asset = media.items.find((item) => item.id === "house-oaks");
  assert.ok(asset);
  const digest = "a".repeat(64);
  Object.assign(asset, {
    src: `/cms-media/${digest}.webp`,
    sourceUrl: `/cms-media/${digest}.webp`,
    width: 1600,
    height: 900,
  });

  assert.deepEqual(parseSiteData("media", media), media);

  asset.sourceUrl = "/cms-media/" + "b".repeat(64) + ".webp";
  assert.throws(() => parseSiteData("media", media), CmsError);
});
