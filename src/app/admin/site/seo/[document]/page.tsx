import { notFound } from "next/navigation";
import { sectionIds, type SectionId } from "@/content/sections";
import { SiteEditScreen } from "@/components/site-admin/edit-screen";
import { hasSiteKey } from "@/server/cms/model";

export default async function EditSeo({ params, searchParams }: {
  params: Promise<{ document: string }>;
  searchParams: Promise<{ item?: string }>;
}) {
  const { document } = await params;
  const { item } = await searchParams;
  if (document === "karta" || document === "pravila") {
    return <SiteEditScreen documentKey="contacts" seoOnly seoPage={document} />;
  }
  if (!hasSiteKey(document) || (document !== "book" && document !== "partnery" && document !== "blog" && !sectionIds.includes(document as SectionId))) notFound();
  return <SiteEditScreen documentKey={document} seoOnly selectedItem={item} />;
}
