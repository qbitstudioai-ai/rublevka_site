import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { siteDefaults } from "@/server/cms/defaults";
import type { SiteData } from "@/server/cms/model";
import { catalogFor, contactLinks } from "@/server/cms/public";
import { GuestGuide } from "./guide-page";
import { GuestRulesPage } from "./guest-rules-page";

// The shared footer uses the original events application's classic JSX transform.
Object.assign(globalThis, { React });

function renderContacts(guestInformation?: SiteData["contacts"]["guestInformation"], mini = false) {
  return renderToStaticMarkup(
    <GuestGuide id="kontakty" page={siteDefaults.kontakty} mini={mini}
      contact={contactLinks({ ...siteDefaults.contacts, guestInformation })}
      catalog={catalogFor(siteDefaults.media.items)} />,
  );
}

test("contacts place the rules link directly after the existing map action", () => {
  const html = renderContacts({ visitingTerms: "Опубликованные правила посещения" });
  assert.match(html, /Открыть в Яндекс Картах[^<]*<span[^>]*>[^<]+<\/span><\/a><a[^>]*href="\/pravila"[^>]*>Правила посещения и проживания →<\/a>/);
  assert.doesNotMatch(html, /Опубликованные правила посещения/);
});

test("Mini App contacts link to internal rules without duplicating their contents", () => {
  const html = renderContacts({ stayRules: "Опубликованные правила проживания" }, true);
  assert.match(html, /Карта территории<\/a><a[^>]*href="\/miniapp\/pravila"[^>]*>Правила посещения и проживания →<\/a>/);
  assert.doesNotMatch(html, /Опубликованные правила проживания/);
});

test("contacts omit the rules link if only check-in and check-out are published", () => {
  const times = { visitingTerms: "", stayRules: "", checkIn: "14:30", checkOut: "11:00" };
  assert.doesNotMatch(renderContacts(times), /href="\/pravila"/);
  assert.doesNotMatch(renderContacts(times, true), /href="\/miniapp\/pravila"/);
});

test("the rules page preserves multiline text, hides empty blocks and omits private CMS fields", () => {
  const contacts = {
    ...siteDefaults.contacts,
    guestInformation: {
      visitingTerms: "Первый абзац.\n\nВторой абзац.\nПеренос строки.",
      checkOut: "11:00",
      restaurant: "Служебное описание ресторана",
      faq: [{ question: "Служебный вопрос", answer: "Служебный ответ" }],
    },
  };
  const html = renderToStaticMarkup(<GuestRulesPage contacts={contacts} mini />);
  assert.match(html, /href="\/miniapp\/kontakty"[^>]*>← К контактам<\/a>/);
  assert.match(html, /<details><summary><h2>Правила посещения<\/h2><\/summary>/);
  assert.match(html, /Первый абзац\.\n\nВторой абзац\.\nПеренос строки\./);
  assert.match(html, /<dt>Выезд<\/dt><dd>11:00<\/dd>/);
  assert.doesNotMatch(html, /<h2>Правила проживания<\/h2>|<dt>Заезд<\/dt>|Служебн/u);
});
