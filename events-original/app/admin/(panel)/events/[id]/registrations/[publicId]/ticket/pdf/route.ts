import { isAdmin } from "@/lib/server/admin-auth";
import { getDb } from "@/lib/server/db";
import { getStaffTicket } from "@/lib/server/ticket-data";
import { ticketPdfResponse } from "@/lib/server/ticket-pdf";
import { ticketPrivateHeaders } from "@/lib/ticket";

export async function GET(_request: Request, { params }: RouteContext<"/admin/events/[id]/registrations/[publicId]/ticket/pdf">) {
  if (!(await isAdmin())) return new Response(null, { status: 401, headers: ticketPrivateHeaders });
  const { id, publicId } = await params;
  const details = await getStaffTicket(getDb(), id, publicId);
  return ticketPdfResponse(details?.ticket ?? null);
}
