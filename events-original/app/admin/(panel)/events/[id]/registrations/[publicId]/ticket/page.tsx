import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketExperience } from "@/components/TicketExperience";
import { requireAdmin } from "@/lib/server/admin-auth";
import { getDb } from "@/lib/server/db";
import { getStaffTicket } from "@/lib/server/ticket-data";

export const metadata: Metadata = {
  title: "Билет на мероприятие — Рублёвка",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
};

export default async function StaffTicketPage({ params }: PageProps<"/admin/events/[id]/registrations/[publicId]/ticket">) {
  await requireAdmin();
  const { id, publicId } = await params;
  const details = await getStaffTicket(getDb(), id, publicId);
  if (!details) notFound();
  const { ticket, guestKey } = details;
  return (
    <TicketExperience
      ticket={ticket}
      pdf={`/meropriyatiya/admin/events/${id}/registrations/${publicId}/ticket/pdf`}
      paymentBase="/payment"
      actions={<a className="ticket-action" href={`/meropriyatiya/ticket/${guestKey}`}>Гостевая ссылка</a>}
    />
  );
}
