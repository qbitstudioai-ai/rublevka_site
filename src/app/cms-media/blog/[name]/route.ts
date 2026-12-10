import { blogImageAllowed } from "@/server/cms/blog";
import { cmsImageResponse } from "@/server/cms/image";
import { cmsEnabled } from "@/server/cms/public";

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!cmsEnabled() || !(await blogImageAllowed(name, true))) return new Response(null, { status: 404 });
  return cmsImageResponse(name, "no-store", "blog");
}
