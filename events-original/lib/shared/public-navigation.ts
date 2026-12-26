export const homeLink = { label: "РУБЛЕВКА", href: "/" } as const;
export const bookingLink = { label: "ВЫБРАТЬ ДАТЫ", href: "/bronirovanie" } as const;

export const navigationItems = [
  { label: "Проживание", href: "/prozhivanie" },
  {
    label: "Инфраструктура комплекса",
    links: [
      { label: "Беседки", href: "/besedki" },
      { label: "Банкетные залы", href: "/banketnye-zaly" },
      { label: "Баня", href: "/banya" },
      { label: "Услуги", href: "/uslugi" },
      { label: "Карта комплекса", href: "/karta" },
    ],
  },
  { label: "Мероприятия", href: "/meropriyatiya" },
  { label: "ДОП. УСЛУГИ", href: "/dop-uslugi" },
  { label: "Галерея", href: "/galereya" },
  { label: "Блог Рублевки", href: "/blog" },
  { label: "Партнёры", href: "/partnery" },
  { label: "Контакты", href: "/kontakty" },
] as const;

export function navigationCurrent(pathname: string, href: string): "page" | "location" | undefined {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === href) return "page";
  if (href !== "/" && path.startsWith(href + "/")) return "location";
}
