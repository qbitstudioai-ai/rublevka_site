import { AccommodationPage, accommodationMetadata } from "@/components/guide/accommodation-page";
import "../../[section]/guide.css";
import "../../[section]/lodging.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  return accommodationMetadata((await params).id);
}

export default async function Page({ params }: Props) {
  return <AccommodationPage id={(await params).id} />;
}
