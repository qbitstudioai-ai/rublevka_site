"use server";

import { revalidatePath } from "next/cache";
import { requireBlogMutation, SiteAccessError } from "@/server/cms/auth";
import { changeBlogNote, privateBlogMedia, readBlogNote, type BlogCommand } from "@/server/cms/blog";
import { CmsError } from "@/server/cms/model";
import { cmsEnabled } from "@/server/cms/public";

export async function updateBlogNote(command: BlogCommand, params: {
  id?: string; revision?: number; content?: unknown; historyId?: string; confirmed?: boolean;
}) {
  try {
    const user = await requireBlogMutation();
    if (command === "publish" && !cmsEnabled()) throw new CmsError("Публикация отключена настройками CMS.");
    if (command === "delete" && params.confirmed !== true) throw new CmsError("Подтвердите удаление записки.");
    const status = await changeBlogNote({ ...params, command }, user.id);
    if (command !== "save") {
      revalidatePath("/blog");
      revalidatePath("/miniapp/blog");
      if (status.slug) {
        revalidatePath("/blog/" + status.slug);
        revalidatePath("/miniapp/blog/" + status.slug);
      }
      revalidatePath("/sitemap.xml");
    }
    revalidatePath("/admin/site/blog");
    const record = await readBlogNote(status.id);
    return { record, assets: command === "restore" && record ? await privateBlogMedia(record.draft) : undefined };
  } catch (error) {
    return { error: error instanceof SiteAccessError || error instanceof CmsError ? error.message : "Изменения не удалось сохранить. Повторите попытку." };
  }
}
