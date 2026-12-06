import { ZodError } from "zod";
import { assistantEvents, assistantEventQuery } from "../../../../../lib/server/assistant-events";
import { getDb } from "../../../../../lib/server/db";
import { hasEventsAccess, privateEventsReply as reply } from "../../../../../lib/server/internal-access";

export function GET(request: Request) {
  if (!hasEventsAccess(request)) return reply({ error: "unauthorized" }, 401);
  try {
    const params = new URL(request.url).searchParams;
    const { id } = assistantEventQuery.parse(Object.fromEntries(params));
    return reply(assistantEvents(getDb(), id ?? null, params));
  } catch (error) {
    if (error instanceof ZodError) return reply({ error: "invalid_input" }, 400);
    console.error("Assistant SQLite read failed");
    return reply({ error: "temporarily_unavailable" }, 503);
  }
}
