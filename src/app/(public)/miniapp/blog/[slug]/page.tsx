import { BlogDetail } from "@/components/blog/blog-page";
import { blogNoteMetadata } from "@/server/cms/blog-public";
import "../../../blog/blog.css";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  return blogNoteMetadata((await params).slug, true);
}

export default async function Page({ params }: Props) {
  return <BlogDetail slug={(await params).slug} mini />;
}
