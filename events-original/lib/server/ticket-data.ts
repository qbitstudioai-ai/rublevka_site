import type Database from "better-sqlite3";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { formatDateTime, formatEventDate } from "../format";
import { formatRub, priceText } from "../money";
import { getPublicSettings } from "./public-data";
import { getEventById } from "./repo/events";
import { getRegistrationById, getRegistrationByPublicId, getRegistrationByTicketKey, type RegistrationWithActivities } from "./repo/registrations";
import { resolveUploadPath } from "./uploads";
import { idSchema, publicIdSchema } from "./validation";
import type { TicketDetails } from "../ticket";

const basePath = "/meropriyatiya";
export const ticketPublicDir = path.resolve("public");

export function getGuestTicket(db: Database.Database, key: string) {
  if (!/^[a-f0-9]{48}$/.test(key)) return null;
  return loadTicket(db, getRegistrationByTicketKey(db, key));
}

export function getStaffRegistration(db: Database.Database, reference: string) {
  if (publicIdSchema.safeParse(reference).success) return getRegistrationByPublicId(db, reference);
  const number = reference.startsWith("staff-") ? idSchema.safeParse(reference.slice(6)) : null;
  return number?.success ? getRegistrationById(db, number.data) : null;
}

export async function getStaffTicket(db: Database.Database, event: string, reference: string) {
  const eventId = idSchema.safeParse(event);
  if (!eventId.success) return null;
  const registration = getStaffRegistration(db, reference);
  if (!registration || registration.event_id !== eventId.data) return null;
  const ticket = await loadTicket(db, registration);
  return ticket ? { ticket, guestKey: registration.ticket_key } : null;
}

async function loadTicket(db: Database.Database, registration: RegistrationWithActivities | null) {
  if (!registration) return null;
  const event = getEventById(db, registration.event_id);
  if (!event) return null;

  // Исторические записи используют текущее расписание. У новых отсутствие окончания тоже часть snapshot.
  const snapshot = registration.event_date_snapshot !== null;
  const start = registration.event_date_snapshot ?? event.event_date;
  const startTime = registration.start_time_snapshot ?? event.start_time;
  const end = snapshot ? registration.end_date_snapshot : event.end_date;
  const endTime = snapshot ? registration.end_time_snapshot : event.end_time;
  const sameDay = !end || end === start;
  const schedule = sameDay
    ? [`${formatEventDate(start)} · ${startTime}${endTime ? "–" + endTime : ""}`]
    : [`Начало · ${formatEventDate(start)}, ${startTime}`, `Окончание · ${formatEventDate(end)}${endTime ? ", " + endTime : ""}`];

  const payment = getPublicSettings(db).payment;
  const status = registration.fixed_total_kopecks > 0 ? "unconfirmed" : "free";
  const ticket: TicketDetails = {
    eventTitle: registration.event_title_snapshot ?? event.title,
    schedule,
    facts: [
      { label: "ФИО гостя", value: registration.full_name },
      { label: "Телефон", value: registration.phone },
      { label: "Билет оформлен", value: formatDateTime(registration.created_at) },
      { label: "Откуда узнали о нас", value: registration.referral_source ?? "Не указано" },
    ],
    prices: [
      { title: "Участие в мероприятии", price: registration.event_price_kopecks ? formatRub(registration.event_price_kopecks) : "Бесплатно" },
      ...registration.activities.map((activity) => ({
        title: activity.activity_title_snapshot,
        price: priceText(activity.pricing_type_snapshot, activity.fixed_price_kopecks_snapshot, activity.price_suffix_snapshot),
      })),
    ],
    total: formatRub(registration.fixed_total_kopecks),
    status,
    paymentId: registration.public_id,
    qr: status === "unconfirmed" && await hasQrFile(payment.qr?.src) ? payment.qr : null,
    hasPhonePayment: !!payment.phone,
  };
  return ticket;
}

// Билет встраивает только медиа с нашего сервера. Не запрашиваем внешний URL из настроек.
function qrFile(src?: string) {
  if (!src?.startsWith(basePath + "/")) return null;
  const relative = src.slice(basePath.length + 1);
  if (relative.startsWith("media/")) return resolveUploadPath(relative.slice(6));
  if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(?:png|webp|jpe?g)$/.test(relative)) return null;
  return path.join(ticketPublicDir, relative);
}

async function hasQrFile(src?: string) {
  const file = qrFile(src);
  return file ? access(file).then(() => true, () => false) : false;
}

export async function ticketQrPng(src?: string) {
  const file = qrFile(src);
  if (!file) return null;
  try {
    return await sharp(await readFile(/*turbopackIgnore: true*/ file)).flatten({ background: "white" }).png().toBuffer();
  } catch {
    return null;
  }
}
