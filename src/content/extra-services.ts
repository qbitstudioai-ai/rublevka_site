export const extraServicesKey = "dop-uslugi";
export const extraServicesPath = "/dop-uslugi";
export const extraServicesTitle = "Доп. услуги";
export const extraServicesSearchTitle = "Доп. услуги загородного комплекса «Рублевка»";
export const extraServicesDescription = "Дополнительные услуги загородного комплекса «Рублевка» с описаниями и ценами.";

export function extraServicesCategoryHref(id: string) {
  return `${extraServicesPath}/${id}`;
}

const wholeRubles = new Intl.NumberFormat("ru-RU", {
  style: "currency", currency: "RUB", minimumFractionDigits: 0,
});
const rublesAndKopecks = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" });

export function extraServicePrice(price: string) {
  const amount = Number(price.replace(",", "."));
  if (!Number.isFinite(amount)) return price;
  return (Number.isInteger(amount) ? wholeRubles : rublesAndKopecks).format(amount);
}
