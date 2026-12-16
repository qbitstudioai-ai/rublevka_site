import { after } from "next/server";
import { todayIso } from "../format";
import { getDb } from "./db";
import { toReceipt } from "./public-data";
import { clientKey, hitRateLimit } from "./rate-limit";
import { getPublishedEventBySlug } from "./repo/events";
import { createRegistration, RegistrationError } from "./repo/registrations";
import { readTelegramConfig } from "./telegram.mjs";
import { deliverRegistrationNotification } from "./telegram-outbox.mjs";
import { registrationSchema, toFieldErrors } from "./validation";
import { SLUG_PATTERN } from "../slug";

import type { RegisterResult } from "../types";
import { registrationTestEnabled } from "../shared/registration-test-mode";

/**
 * Реальная регистрация участника. Клиент передаёт только данные участника и id услуг;
 * стоимость, принадлежность услуг мероприятию и snapshots определяет сервер.
 */
export async function registerParticipant(requestHeaders: Headers, slug: unknown, payload: unknown): Promise<RegisterResult> {
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) return { ok: false, message: "Мероприятие не найдено." };

  const host = requestHeaders.get("host") ?? "";
  if (!registrationTestEnabled(host))
    return { ok: false, message: "Приём заявок пока закрыт." };
  // Лимит применяется, когда IP известен (за обратным прокси); общий ключ не должен блокировать всех.
  const key = clientKey(requestHeaders);
  if (key !== "direct" && hitRateLimit(`register:${key}`, 20, 10 * 60 * 1000)) {
    return { ok: false, message: "Слишком много попыток регистрации. Попробуйте через несколько минут." };
  }

  const parsed = registrationSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, fieldErrors: toFieldErrors(parsed.error), message: "Проверьте данные участника." };

  try {
    const db = getDb();
    const event = getPublishedEventBySlug(db, slug);
    if (!event) return { ok: false, message: "Регистрация на это мероприятие закрыта." };
    // Одна транзакция: регистрация, snapshots и pending-запись outbox (если Telegram настроен).
    const telegram = readTelegramConfig();
    // Дата проверяется внутри транзакции: даже открытая со вчера вкладка не сохранит регистрацию на прошедшее мероприятие.
    const registration = createRegistration(db, event.id, parsed.data, { enqueueTelegram: !!telegram, today: todayIso() });

    // Быстрая попытка после ответа пользователю. Если она не удалась или процесс остановился,
    // запись остаётся в outbox и будет отправлена командой telegram:retry или из админки.
    if (telegram) after(() => deliverRegistrationNotification(db, telegram, registration.id).catch(() => undefined));

    return { ok: true, receipt: toReceipt(registration, event.title) };
  } catch (error) {
    if (error instanceof RegistrationError) return { ok: false, message: error.message };
    console.error("Ошибка сохранения регистрации", error);
    return { ok: false, message: "Не удалось сохранить регистрацию. Попробуйте ещё раз." };
  }
}
