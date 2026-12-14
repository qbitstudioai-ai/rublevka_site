import Link from "next/link";

export function TicketStaffActions({ eventId, reference }: { eventId: number; reference: string }) {
  const ticket = `/admin/events/${eventId}/registrations/${reference}/ticket`;
  return (
    <div className="a-ticket-actions">
      <Link className="a-link" href={ticket} prefetch={false}>Открыть билет</Link>
      <a className="a-link" href={`/meropriyatiya${ticket}/pdf`} download>Скачать билет PDF</a>
    </div>
  );
}
