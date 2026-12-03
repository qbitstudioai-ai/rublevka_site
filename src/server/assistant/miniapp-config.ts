import { telegramBotId } from "./miniapp-auth";
import { telegramConfiguration } from "./settings";

export function miniAppConfiguration() {
  const botId = process.env.ASSISTANT_MINIAPP_BOT_ID ?? "";
  const secret = process.env.ASSISTANT_MINIAPP_WEBHOOK_KEY;
  const url = process.env.ASSISTANT_MINIAPP_WEBHOOK_URL;
  const telegram = telegramConfiguration();
  if (!process.env.DATABASE_URL || !telegram || !telegramBotId.test(botId) || !secret || secret.length < 32 ||
      [telegram.client, telegram.delivery, process.env.ASSISTANT_OPERATOR_KEY, process.env.ASSISTANT_N8N_CALLBACK_KEY,
        process.env.ASSISTANT_N8N_WEBHOOK_KEY, process.env.ASSISTANT_KNOWLEDGE_KEY, process.env.ASSISTANT_LEAD_DELIVERY_KEY,
        process.env.ASSISTANT_LEAD_PHONE_KEY, process.env.ASSISTANT_EVENTS_KEY].includes(secret) ||
      !url || !URL.canParse(url)) return null;
  const target = new URL(url);
  const local = process.env.NODE_ENV !== "production" && target.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  if ((!local && target.protocol !== "https:") || target.username || target.password || target.hash)
    return null;
  return { botId, secret, target, key: telegram.client };
}
