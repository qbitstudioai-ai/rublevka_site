import assert from "node:assert/strict";
import { test } from "node:test";
import { complexImage, serializeGraph, sharingMetadata } from "../../../events-original/lib/shared/published-metadata";
import { publishedEventSchema } from "../../../events-original/lib/server/event-schema";
import { eventSchema } from "../../../events-original/lib/server/validation";
import type { EventRow } from "../../../events-original/lib/server/repo/events";

const origin = new URL("https://rublevka-launch.example");

test("Open Graph uses the resolved SEO title, canonical and a same-origin published image", () => {
  const page = { title: { absolute: "Рублевка" }, description: "Дубовая роща", alternates: { canonical: "/" } };
  const { openGraph } = sharingMetadata(page, origin, { ...complexImage, src: "/admin/private.webp" });
  assert.deepEqual(openGraph.title, page.title);
  assert.equal(openGraph.description, page.description);
  assert.equal(openGraph.url, origin.origin);
  assert.deepEqual(openGraph.images, [{ url: origin.origin + complexImage.src, width: 959, height: 640, alt: complexImage.alt }]);
});

test("JSON-LD keeps CMS text fenced inside its script", () => {
  const name = "</script><p>x & y\u2028";
  const output = serializeGraph([{ name }]);
  assert.ok(!/[<>&\u2028]/u.test(output));
  assert.equal(JSON.parse(output)["@graph"][0].name, name);
});

test("Event uses published local dates and refuses ambiguous or non-public entries", () => {
  const input = eventSchema.parse({
    title: "Тестовое событие", slug: "seo-future", eventDate: "2099-12-01",
    startTime: "14:30", endDate: "2099-12-02", shortDescription: "Программа",
    locationText: "Загородный комплекс «Рублевка»", status: "published",
  });
  const event = {
    slug: input.slug, title: input.title, status: input.status, event_date: input.eventDate,
    start_time: input.startTime, end_date: input.endDate, location_text: input.locationText,
    short_description: input.shortDescription, seo_indexable: 1,
  } as EventRow;
  const url = origin.origin + "/meropriyatiya/event/seo-future";
  const schema = publishedEventSchema(event, origin, url, complexImage, "2099-11-30");
  assert.equal(schema?.startDate, "2099-12-01T14:30:00+03:00");
  assert.equal(schema?.endDate, "2099-12-02");
  assert.ok(schema && !("eventStatus" in schema) && !("offers" in schema));
  assert.equal(publishedEventSchema(event, origin, url, complexImage, "2099-12-02"), undefined);
  for (const patch of [
    { status: "draft" }, { seo_indexable: 0 }, { slug: "prednovogodnie-prazdniki-dlya-shkolnikov" },
    { location_text: "Другая площадка" },
  ] as Partial<EventRow>[]) {
    assert.equal(publishedEventSchema({ ...event, ...patch }, origin, url, complexImage, "2099-11-30"), undefined);
  }
});
