import { siteRoleAllowsBlog } from "@/server/cms/access";
import { currentSiteUser } from "@/server/cms/auth";
import { blogImageAllowed } from "@/server/cms/blog";
import { cmsImageResponse } from "@/server/cms/image";

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const user = await currentSiteUser();
  if (!user || !siteRoleAllowsBlog(user.role)) return new Response(null, { status: 404 });
  const { name } = await params;
  if (!(await blogImageAllowed(name, false))) return new Response(null, { status: 404 });
  return cmsImageResponse(name, "private, no-store", "blog");
}
