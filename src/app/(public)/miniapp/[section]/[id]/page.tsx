import { GuideObjectPage, guideObjectMetadata } from "@/components/guide/guide-object-page";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ section: string; id: string }> };

export async function generateMetadata({ params }: Props) {
  return guideObjectMetadata(await params, true);
}

export default async function Page({ params }: Props) {
  return <GuideObjectPage {...await params} mini />;
}
