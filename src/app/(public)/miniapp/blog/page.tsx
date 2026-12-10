import { BlogIndex } from "@/components/blog/blog-page";
import { blogTitle } from "@/content/blog";
import "../../blog/blog.css";

export const metadata = { title: blogTitle };

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <BlogIndex query={(await searchParams).page} mini />;
}
