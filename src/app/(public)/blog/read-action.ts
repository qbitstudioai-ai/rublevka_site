"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { blogPath } from "@/content/blog";
import { miniAppHref } from "@/content/miniapp";
import { sameOrigin } from "@/server/request-origin";
import { recordBlogRead } from "@/server/cms/blog";
import { cmsEnabled } from "@/server/cms/public";
import { privacyPreferenceCookie } from "@/server/privacy-preference";
import { allowsOptionalCookies } from "../../../../events-original/lib/shared/privacy-preference";

const visitSchema = z.tuple([z.string().regex(/^[a-z0-9-]{1,120}$/u), z.uuid()]);

export async function registerBlogRead(slug: string, visitId: string) {
  const visit = visitSchema.safeParse([slug, visitId]);
  if (!visit.success || !cmsEnabled() || !(await sameOrigin())) return;
  if (!allowsOptionalCookies((await cookies()).get(privacyPreferenceCookie)?.value)) return;
  if (await recordBlogRead(...visit.data)) {
    revalidatePath(blogPath);
    revalidatePath(miniAppHref(blogPath));
  }
}
