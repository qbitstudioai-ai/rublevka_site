import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { TicketExperience } from "@/components/TicketExperience";
import { getDb } from "@/lib/server/db";
import { getGuestTicket } from "@/lib/server/ticket-data";

export const metadata: Metadata = {
  title: "Билет на мероприятие — Рублёвка",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
};

export default async function TicketPage({ params }: PageProps<"/ticket/[key]">) {
  await connection();
  const { key } = await params;
  const ticket = await getGuestTicket(getDb(), key);
  if (!ticket) notFound();
  return <TicketExperience ticket={ticket} pdf={`/meropriyatiya/ticket/${key}/pdf`} paymentBase="/payment" />;
}
