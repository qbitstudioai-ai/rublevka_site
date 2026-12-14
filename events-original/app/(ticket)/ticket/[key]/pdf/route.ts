import { getDb } from "@/lib/server/db";
import { getGuestTicket } from "@/lib/server/ticket-data";
import { ticketPdfResponse } from "@/lib/server/ticket-pdf";

export async function GET(request: Request, { params }: RouteContext<"/ticket/[key]/pdf">) {
  const { key } = await params;
  const ticket = await getGuestTicket(getDb(), key);
  return ticketPdfResponse(ticket, new URL(request.url).searchParams.get("view") === "1");
}
