import { PHASE_PRODUCTION_BUILD } from "next/constants";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD ||
      !process.env.ASSISTANT_MINIAPP_WEBHOOK_URL) return;
  const { miniAppConfiguration } = await import("./server/assistant/miniapp-config");
  const config = miniAppConfiguration();
  if (config) {
    const { startMiniAppDelivery } = await import("./server/assistant/miniapp-delivery");
    startMiniAppDelivery(config);
  }
}
