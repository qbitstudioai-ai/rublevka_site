import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { miniAppEventsPath } from "@/content/miniapp";
import { getMiniAppTicket } from "@/server/events/miniapp";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";
import { TicketExperience } from "../../../../../../../events-original/components/TicketExperience";

export const dynamic = "force-dynamic";
export const metadata = { title: "Билет на мероприятие — Рублёвка", referrer: "no-referrer" as const };

export default async function MiniAppTicketPage({ params }: { params: Promise<{ key: string }> }) {
  const [jar, { key }] = await Promise.all([cookies(), params]);
  if (!isPrivacyPreference(jar.get(privacyPreferenceCookie)?.value) || !/^[a-f0-9]{48}$/.test(key)) notFound();
  const ticket = await getMiniAppTicket(key);
  if (!ticket) notFound();

  const pdf = `/meropriyatiya/ticket/${key}/pdf`;
  return (
    <TicketExperience ticket={ticket} pdf={pdf} paymentBase={miniAppEventsPath + "/payment"}
      actions={<a className="ticket-action" data-mini-external="" href={pdf + "?view=1"} target="_blank" rel="noopener noreferrer">Открыть PDF в браузере</a>} />
  );
}
