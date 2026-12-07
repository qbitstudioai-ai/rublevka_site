import type { CmsItem } from "@/server/cms/model";

const plural = new Intl.PluralRules("ru");
const guestForms = { one: "гость", few: "гостя", many: "гостей", other: "гостя", two: "гостя", zero: "гостей" };
const guests = (count: number) => `${count} ${guestForms[plural.select(count)]}`;
const rubles = new Intl.NumberFormat("ru-RU");

export function accommodationSummary({ detail, lodging }: CmsItem) {
  const { standardCapacity, maximumCapacity } = lodging ?? {};
  if (standardCapacity === undefined)
    return maximumCapacity === undefined ? detail : `До ${maximumCapacity} гостей`;
  return maximumCapacity !== undefined && maximumCapacity > standardCapacity
    ? `${guests(standardCapacity)} · до ${maximumCapacity} гостей`
    : guests(standardCapacity);
}

export function accommodationFacts({ lodging }: CmsItem) {
  const { standardCapacity, maximumCapacity, adults, children, bedrooms, beds, extraBeds, extraBedPriceRub } = lodging ?? {};
  return [
    { label: "Стандартное размещение", value: standardCapacity === undefined ? undefined : guests(standardCapacity) },
    { label: "Максимальное размещение", value: maximumCapacity === undefined ? undefined : guests(maximumCapacity) },
    { label: "Взрослых", value: adults },
    { label: "Детей", value: children },
    { label: "Спальни", value: bedrooms },
    { label: "Стандартные спальные места", value: beds },
    { label: "Дополнительные спальные места", value: extraBeds },
    { label: "Стоимость дополнительного места",
      value: extraBedPriceRub === undefined ? undefined : `${rubles.format(extraBedPriceRub)} ₽/сутки` },
  ].filter(({ value }) => value !== undefined);
}
