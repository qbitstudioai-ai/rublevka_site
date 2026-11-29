import type { Metadata } from "next";
import type { ImageAsset } from "./types";

/**
 * Официальный логотип комплекса (logotip_rublevka-1-scaled.webp с rublevka34.com, уменьшен до 360 px).
 * Лежит на нашем сервере: браузер посетителя не обращается к сторонним, в том числе зарубежным, сервисам.
 */
export const BRAND_LOGO: ImageAsset = {
  src: "/meropriyatiya/brand/rublevka-logo.webp",
  alt: "Загородный комплекс «Рублёвка»",
};

/** Значки из HTML rublevka34.com. Для Apple Touch сохранены те же пиксели в PNG. */
export const BRAND_ICONS = {
  icon: [
    { url: "/meropriyatiya/brand/favicon-32.webp", sizes: "32x32", type: "image/webp" },
    { url: "/meropriyatiya/brand/favicon-192.webp", sizes: "192x192", type: "image/webp" },
  ],
  apple: { url: "/meropriyatiya/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
} satisfies NonNullable<Metadata["icons"]>;

/** Основной сайт комплекса: логотип и пустое состояние списка мероприятий ведут сюда. */
export const MAIN_SITE_URL = "/";

/** Банк единого QR оплаты — используется в инструкции и на кнопке «Открыть Сбербанк». */
export const PAYMENT_BANK_NAME = "Сбербанк";
