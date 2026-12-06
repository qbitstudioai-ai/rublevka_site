import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PaymentExperience } from "@/components/PaymentExperience";
import { PublicSiteHeader } from "@/components/PublicSiteHeader";
import { GroveFooter } from "@/components/GroveFooter";
import { BRAND_LOGO } from "@/lib/brand";
import { getDb } from "@/lib/server/db";
import { getPaymentDetails } from "@/lib/server/public-data";
import { publicIdSchema } from "@/lib/server/validation";

export const metadata: Metadata = {
  title: "Оплата — Рублёвка",
  description: "Оплата дополнительных услуг мероприятия по QR-коду или по номеру телефона.",
  // Персональная страница: не индексировать и не передавать адрес третьим сайтам.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type PageProps = {
  params: Promise<{ publicId: string }>;
};

/**
 * Оплата доступна только после регистрации: сумма, ФИО и состав услуг
 * берутся из сохранённой регистрации и её snapshots, а не из адреса страницы.
 */
export default async function PaymentPage({ params }: PageProps) {
  await connection();
  const parsedId = publicIdSchema.safeParse((await params).publicId);
  if (!parsedId.success) notFound();

  const details = getPaymentDetails(getDb(), parsedId.data);
  if (!details) notFound();

  return (
    <div className="public-site-shell">
      <PublicSiteHeader />
      <PaymentExperience details={details} logo={BRAND_LOGO} />
      <GroveFooter />
    </div>
  );
}
