import { timingSafeEqual } from "node:crypto";

export function hasEventsAccess(request: Request) {
  const key = process.env.ASSISTANT_EVENTS_KEY;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + (key ?? ""));
  return !!key && actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function privateEventsReply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
