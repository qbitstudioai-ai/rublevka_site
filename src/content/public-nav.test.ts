import assert from "node:assert/strict";
import test from "node:test";

import { bookingLink, homeLink, navigationItems, navigationCurrent } from "./public-nav";

test("public menu has the approved order, labels and destinations", () => {
  assert.deepEqual([homeLink, ...navigationItems, bookingLink], [
    { label: "РУБЛЕВКА", href: "/" },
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
    { label: "ВЫБРАТЬ ДАТЫ", href: "/bronirovanie" },
  ]);
});

test("marks only the page or the enclosing section as current", () => {
  assert.equal(navigationCurrent("/blog", "/blog"), "page");
  assert.equal(navigationCurrent("/blog/", "/blog"), "page");
  assert.equal(navigationCurrent("/blog/zapiska", "/blog"), "location");
  assert.equal(navigationCurrent("/banketnye-zaly/zal", "/banketnye-zaly"), "location");
  assert.equal(navigationCurrent("/meropriyatiya/event/tur", "/meropriyatiya"), "location");
  assert.equal(navigationCurrent("/blogger", "/blog"), undefined);
  assert.equal(navigationCurrent("/blog", "/"), undefined);
});
