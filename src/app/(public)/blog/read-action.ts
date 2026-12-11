"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { blogPath } from "@/content/blog";
import { miniAppHref } from "@/content/miniapp";
import { sameOrigin } from "@/server/admin/session";
import { recordBlogRead } from "@/server/cms/blog";
import { cmsEnabled } from "@/server/cms/public";

const visitSchema = z.tuple([z.string().regex(/^[a-z0-9-]{1,120}$/u), z.uuid()]);

export async function registerBlogRead(slug: string, visitId: string) {
  const visit = visitSchema.safeParse([slug, visitId]);
  if (!visit.success || !cmsEnabled() || !(await sameOrigin())) return;
  if (await recordBlogRead(...visit.data)) {
    revalidatePath(blogPath);
    revalidatePath(miniAppHref(blogPath));
  }
}
