import type { Metadata } from "next";
import { BlogIndex } from "@/components/blog/blog-page";
import { blogNotes, blogPath, blogSettings, previewRobots } from "@/content/blog";

export const metadata: Metadata = {
  title: blogSettings.seoTitle,
  description: blogSettings.seoDescription,
  alternates: { canonical: blogPath },
  robots: previewRobots,
};

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const mode = process.env.BLOG_REVIEW_MODE;
  const { state } = await searchParams;
  return <BlogIndex notes={blogNotes(state === "empty" ? "empty" : mode)} preview={mode === "demo"} />;
}
