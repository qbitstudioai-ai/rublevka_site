import { PHASE_PRODUCTION_BUILD } from "next/constants";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD ||
      !process.env.DATABASE_URL) return;
  if (process.env.ASSISTANT_MINIAPP_WEBHOOK_URL) {
    const { miniAppConfiguration } = await import("./server/assistant/miniapp-config");
    const config = miniAppConfiguration();
    if (config) {
      const { startMiniAppDelivery } = await import("./server/assistant/miniapp-delivery");
      startMiniAppDelivery(config);
    }
  }
  if (process.env.ASSISTANT_CONTACT_WEBHOOK_URL) {
    const { contactWebhookConfiguration, startContactDelivery } = await import("./server/assistant/contact-delivery");
    const config = contactWebhookConfiguration();
    if (config) startContactDelivery(config);
  }
}
