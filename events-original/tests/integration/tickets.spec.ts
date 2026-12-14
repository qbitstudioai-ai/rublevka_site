import { expect, test } from "@playwright/test";
import { freshDb, makeActivity, makeEvent } from "./helpers";
import { createRegistration, getRegistrationById } from "../../lib/server/repo/registrations";
import { getGuestTicket, getStaffTicket } from "../../lib/server/ticket-data";
import { registrationSchema } from "../../lib/server/validation";
import { ticketPaymentInstruction } from "../../lib/ticket";

test("билет использует снимки, защищён ключом и не добавляет регистрации при повторном чтении", async () => {
  const { db } = freshDb();
  const { id } = makeEvent(db, { title: "Тестовый вечер", price: "1200", startTime: "17:00" });
  const activity = makeActivity(db, id, { title: "Тестовое чаепитие", price: "350" });
  const referral = "От друзей ".repeat(20).trimEnd() + ".";
  const registration = createRegistration(db, id, registrationSchema.parse({
    fullName: "Тестовый Гость", phone: "+7 000 000-00-00", referralSource: `  ${referral}  `, activityIds: [activity],
  }));
  expect(registration.ticket_key).toMatch(/^[a-f0-9]{48}$/);
  expect(registration.referral_source).toHaveLength(200);
  db.prepare("UPDATE events SET title = 'Изменено', start_time = '20:00', price_kopecks = NULL WHERE id = ?").run(id);
  db.prepare("DELETE FROM activities WHERE id = ?").run(activity);
  db.prepare("UPDATE app_settings SET payment_qr_image = NULL, payment_phone = NULL").run();

  const ticket = await getGuestTicket(db, registration.ticket_key);
  expect(ticket).toMatchObject({
    eventTitle: "Тестовый вечер",
    schedule: [expect.stringContaining("17:00")],
    facts: expect.arrayContaining([{ label: "Откуда узнали о нас", value: referral }]),
    prices: [{ title: "Участие в мероприятии", price: "1 200 ₽" }, { title: "Тестовое чаепитие", price: "350 ₽" }],
    total: "1 550 ₽",
    status: "unconfirmed",
    qr: null,
  });
  expect(ticketPaymentInstruction(ticket!)).toContain("обратитесь к администратору");
  expect(await getGuestTicket(db, registration.public_id)).toBeNull();
  expect(await getGuestTicket(db, "0".repeat(48))).toBeNull();
  expect(await getGuestTicket(db, registration.ticket_key)).toEqual(ticket);
  expect(await getStaffTicket(db, String(id + 1), `staff-${registration.id}`)).toBeNull();
  expect(await getStaffTicket(db, String(id), `staff-${registration.id}`)).toEqual({ ticket, guestKey: registration.ticket_key });
  expect(db.prepare("SELECT COUNT(*) AS count FROM registrations").get()).toEqual({ count: 1 });
});

test("запись прежней версии получает ключ, сохраняет пустой источник и формирует бесплатный билет", async () => {
  const { db } = freshDb();
  const { id } = makeEvent(db);
  const old = db.prepare("INSERT INTO registrations (public_id, event_id, full_name, phone, fixed_total_kopecks) VALUES (?, ?, ?, ?, 0)")
    .run("legacy", id, "Тестовый Гость", "+7 000 000-00-00");
  const registration = getRegistrationById(db, Number(old.lastInsertRowid))!;
  expect(registration.referral_source).toBeNull();
  expect(registration.event_date_snapshot).toBeNull();
  const ticket = await getGuestTicket(db, registration.ticket_key);
  expect(ticket).toMatchObject({
    status: "free",
    qr: null,
    facts: expect.arrayContaining([{ label: "Откуда узнали о нас", value: "Не указано" }]),
  });
  expect(ticketPaymentInstruction(ticket!)).toBeNull();
});
