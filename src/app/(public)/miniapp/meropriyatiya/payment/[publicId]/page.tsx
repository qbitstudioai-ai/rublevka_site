import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { miniAppEventsPath } from "@/content/miniapp";
import { getMiniAppPayment } from "@/server/events/miniapp";
import { isPrivacyPreference, privacyPreferenceCookie } from "@/server/privacy-preference";
import { PaymentExperience } from "../../../../../../../events-original/components/PaymentExperience";
import { registrationTestEnabled } from "../../../../../../../events-original/lib/shared/registration-test-mode";
import "../../events.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Оплата — Рублевка в Telegram", referrer: "no-referrer" as const };

export default async function MiniAppPaymentPage({ params }: PageProps<"/miniapp/meropriyatiya/payment/[publicId]">) {
  const [requestHeaders, jar, { publicId }] = await Promise.all([headers(), cookies(), params]);
  if (!registrationTestEnabled(requestHeaders.get("host") ?? "") ||
      !isPrivacyPreference(jar.get(privacyPreferenceCookie)?.value)) notFound();
  const details = await getMiniAppPayment(publicId);
  if (!details) notFound();
  return <div className="mini-content mini-event-ui"><PaymentExperience details={details} eventBase={miniAppEventsPath + "/event"} mini /></div>;
}
