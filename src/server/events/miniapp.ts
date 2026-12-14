import "server-only";
import type { ActivityView, EventCardView, EventView, PaymentDetails } from "../../../events-original/lib/types";

import type { TicketDetails } from "../../../events-original/lib/ticket";

export type MiniAppEvent = {
  event: EventView;
  activities: ActivityView[];
  closed: boolean;
  registrationOpen: boolean;
};

export const miniAppEventsOrigin = () => process.env.EVENTS_ORIGINAL_ORIGIN ?? "http://127.0.0.1:3271";

export async function miniAppEventsRequest<T>(params?: Record<string, string>, payload?: { value: unknown }): Promise<T | null> {
  const key = process.env.ASSISTANT_EVENTS_KEY;
  if (!key) throw new Error("Events access is unavailable");
  const url = new URL("/meropriyatiya/api/internal/miniapp", miniAppEventsOrigin());
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    method: payload ? "POST" : "GET",
    headers: { Authorization: "Bearer " + key, ...(payload && { "Content-Type": "application/json" }) },
    body: payload ? JSON.stringify(payload.value) : undefined,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Events request failed");
  return response.json() as Promise<T>;
}

export const listMiniAppEvents = () => miniAppEventsRequest<EventCardView[]>();
export const getMiniAppEvent = (event: string) => miniAppEventsRequest<MiniAppEvent>({ event });
export const getMiniAppTicket = (ticket: string) => miniAppEventsRequest<TicketDetails>({ ticket });
export const getMiniAppPayment = (payment: string) => miniAppEventsRequest<PaymentDetails>({ payment });
