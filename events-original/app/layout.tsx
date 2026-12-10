import type { Metadata } from "next";
import { BRAND_ICONS } from "../lib/brand";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/500.css";
import "@fontsource/montserrat/600.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL?.trim() || "http://localhost:3000"),
  icons: BRAND_ICONS,
  robots: { index: false, follow: false },
  title: "Регистрация участников — Встреча на Рублёвке",
  description: "Анкета регистрации участников мероприятия загородного комплекса «Рублёвка» с выбором дополнительных активностей.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" data-scroll-behavior="smooth">
      <head>
        <link rel="preload" href="/meropriyatiya/fonts/BalkaraFreeCond.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
