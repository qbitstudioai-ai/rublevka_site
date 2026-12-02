import { findPhoneNumbersInText, parsePhoneNumberFromString } from "libphonenumber-js/max";

export function normalizePhone(text: string) {
  const formatted = text.trim().replace(/^00(?=\d)/, "+");
  if (!/^\+?[\d\s().-]{7,40}$/.test(formatted)) return null;
  const number = parsePhoneNumberFromString(formatted, { defaultCountry: "RU", extract: false });
  return number?.isValid() && !number.ext ? number.number : null;
}

export function redactPhoneNumbers(text: string) {
  text = text.replace(/(?<![\p{L}\d])00\d(?:[ \t().-]*\d){6,14}(?![\p{L}\d])/gu,
    (candidate) => normalizePhone(candidate) ? "[скрыто]" : candidate);
  const numbers = findPhoneNumbersInText(text, "RU");
  for (const { startsAt, endsAt } of numbers.reverse()) {
    const raw = text.slice(startsAt, endsAt);
    if (/^\d{1,3}(?: \d{3})*$/.test(raw) && /^[ \t]*(?:₽|руб|RUB|[€$])/iu.test(text.slice(endsAt))) continue;
    text = text.slice(0, startsAt) + "[скрыто]" + text.slice(endsAt);
  }
  return normalizePhone(text) ? "[скрыто]" : text;
}
