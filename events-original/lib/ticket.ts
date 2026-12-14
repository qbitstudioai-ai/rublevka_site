import type { ImageAsset } from "./types";

export type TicketDetails = {
  eventTitle: string;
  schedule: string[];
  facts: { label: string; value: string }[];
  prices: { title: string; price: string }[];
  total: string;
  status: "unconfirmed" | "confirmed" | "free";
  paymentId: string;
  qr: ImageAsset | null;
  hasPhonePayment: boolean;
};

export const ticketTitle = "Билет на мероприятие";
export const ticketBot = "https://t.me/Rublevka_Assistent_bot";
export const ticketOrnament = "/meropriyatiya/art/grove-crest.webp";
export const ticketAdmission = "Покажите билет администратору для прохода в загородный комплекс. Администратор находится справа от входа.";
export const ticketBotText = {
  before: "Подписывайтесь на нашего ",
  link: "Телеграм-бота",
  after: ", чтобы не пропустить интересные события.",
};
export const ticketStatusText = {
  unconfirmed: "Регистрация оформлена. Оплата не подтверждена",
  confirmed: "Регистрация оформлена. Оплата подтверждена",
  free: "Регистрация оформлена. Оплата не требуется",
};

export function ticketPaymentInstruction(ticket: TicketDetails) {
  if (ticket.status !== "unconfirmed") return null;
  if (ticket.qr) return "Не забудьте оплатить мероприятие по QR-коду.";
  if (ticket.hasPhonePayment) return "Оплатите мероприятие переводом по номеру телефона со страницы оплаты.";
  return "Для оплаты мероприятия обратитесь к администратору.";
}

export const ticketPrivateHeaders = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};
