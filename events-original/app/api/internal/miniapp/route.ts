import { isRegistrationClosed, todayIso } from "@/lib/format";
import { getDb } from "@/lib/server/db";
import { hasEventsAccess, privateEventsReply as reply } from "@/lib/server/internal-access";
import { getPaymentDetails, getPublicActivities, toEventCardView, toEventView } from "@/lib/server/public-data";
import { registerParticipant } from "@/lib/server/register-participant";
import { getPublishedEventBySlug, listUpcomingPublishedEvents } from "@/lib/server/repo/events";
import { publicIdSchema } from "@/lib/server/validation";
import { getGuestTicket } from "@/lib/server/ticket-data";
import { registrationTestEnabled } from "@/lib/shared/registration-test-mode";
import { SLUG_PATTERN } from "@/lib/slug";

export async function GET(request: Request) {
  if (!hasEventsAccess(request)) return reply({ error: "unauthorized" }, 401);
  const params = new URL(request.url).searchParams;
  const registrationOpen = registrationTestEnabled(request.headers.get("host") ?? "");
  const ticketKey = params.get("ticket");
  if (ticketKey !== null) {
    const ticket = await getGuestTicket(getDb(), ticketKey);
    return ticket ? reply(ticket) : reply({ error: "not_found" }, 404);
  }
  const publicId = params.get("payment");
  if (publicId !== null) {
    if (!registrationOpen || !publicIdSchema.safeParse(publicId).success)
      return reply({ error: "not_found" }, 404);
    const details = getPaymentDetails(getDb(), publicId);
    return details ? reply(details) : reply({ error: "not_found" }, 404);
  }
  const slug = params.get("event");
  const db = getDb();
  if (slug === null) {
    const now = new Date();
    const today = todayIso(now);
    return reply(listUpcomingPublishedEvents(db, today, now).map((event) => toEventCardView(event, today)));
  }
  const event = SLUG_PATTERN.test(slug) ? getPublishedEventBySlug(db, slug) : null;
  if (!event) return reply({ error: "not_found" }, 404);
  const closed = isRegistrationClosed(event);
  return reply({
    event: toEventView(event), closed, registrationOpen,
    activities: closed ? [] : getPublicActivities(db, event.id),
  });
}

export async function POST(request: Request) {
  if (!hasEventsAccess(request)) return reply({ error: "unauthorized" }, 401);
  if (!registrationTestEnabled(request.headers.get("host") ?? ""))
    return reply({ error: "registration_closed" }, 403);
  const slug = new URL(request.url).searchParams.get("event");
  const payload: unknown = await request.json().catch(() => null);
  return reply(await registerParticipant(request.headers, slug, payload));
}
