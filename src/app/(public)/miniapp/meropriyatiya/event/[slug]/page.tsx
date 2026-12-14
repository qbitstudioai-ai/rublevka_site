import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { miniAppEventsPath } from "@/content/miniapp";
import { getMiniAppEvent } from "@/server/events/miniapp";
import { MiniAppRegistration } from "@/components/miniapp/registration";
import { registrationTestEnabled } from "../../../../../../../events-original/lib/shared/registration-test-mode";
import { registerMiniAppParticipant } from "../../actions";
import "../../events.css";

export const dynamic = "force-dynamic";

export default async function MiniAppEventPage({ params }: PageProps<"/miniapp/meropriyatiya/event/[slug]">) {
  const { slug } = await params;
  const [details, requestHeaders] = await Promise.all([getMiniAppEvent(slug), headers()]);
  if (!details) notFound();

  return (
    <main className="mini-content mini-event-ui">
      <MiniAppRegistration event={details.event} activities={details.activities} closed={details.closed}
        registrationOpen={details.registrationOpen && registrationTestEnabled(requestHeaders.get("host") ?? "")}
        listHref={miniAppEventsPath} paymentBase={miniAppEventsPath + "/payment"} ticketBase={miniAppEventsPath + "/ticket"}
        registerAction={registerMiniAppParticipant} />
    </main>
  );
}
