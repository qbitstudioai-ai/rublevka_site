import type { Metadata } from "next";
import { BookingContent } from "@/components/booking/booking-content";
import "../[section]/guide.css";
import "./stay.css";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Выбор дат проживания",
  description:
    "Подберите даты, состав гостей и тип размещения для обращения к администратору Рублевки.",
  alternates: { canonical: "/bronirovanie" },
  robots: { index: false, follow: false },
};
export default function Booking() {
  return <BookingContent />;
}
