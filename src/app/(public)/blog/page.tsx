import { BlogIndex } from "@/components/blog/blog-page";
import { blogIndexMetadata } from "@/server/cms/blog-public";

type Props = { searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ searchParams }: Props) {
  return blogIndexMetadata((await searchParams).page);
}

export default async function Page({ searchParams }: Props) {
  return <BlogIndex query={(await searchParams).page} />;
}
