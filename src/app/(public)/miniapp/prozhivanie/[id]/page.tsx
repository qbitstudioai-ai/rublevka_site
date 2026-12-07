import { AccommodationPage, accommodationMetadata } from "@/components/guide/accommodation-page";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  return accommodationMetadata((await params).id, true);
}

export default async function Page({ params }: Props) {
  return <AccommodationPage id={(await params).id} mini />;
}
