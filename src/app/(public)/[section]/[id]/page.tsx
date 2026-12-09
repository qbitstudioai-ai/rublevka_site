import { GuideObjectPage, guideObjectMetadata } from "@/components/guide/guide-object-page";
import "../guide.css";
import "../lodging.css";
import "../storybook.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ section: string; id: string }> };

export async function generateMetadata({ params }: Props) {
  return guideObjectMetadata(await params);
}

export default async function Page({ params }: Props) {
  return <GuideObjectPage {...await params} />;
}
