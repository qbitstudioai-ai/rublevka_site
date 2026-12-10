import { currentSiteUser } from "@/server/cms/auth";
import { siteRoleAllows } from "@/server/cms/access";
import { cmsImageResponse } from "@/server/cms/image";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const user = await currentSiteUser();
  if (!user || !siteRoleAllows(user.role, false)) return new Response(null, { status: 404 });
  return cmsImageResponse((await params).name, "private, no-store");
}
