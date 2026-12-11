import { BlogIndex } from "@/components/blog/blog-page";
import { blogIndexMetadata } from "@/server/cms/blog-public";
import "../../blog/blog.css";

export function generateMetadata() {
  return blogIndexMetadata(undefined, true);
}

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <BlogIndex query={(await searchParams).page} mini />;
}
