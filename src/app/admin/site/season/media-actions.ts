"use server";

import { revalidatePath } from "next/cache";
import { requireSiteMutation, SiteAccessError } from "@/server/cms/auth";
import { CmsError, parseSiteData } from "@/server/cms/model";
import { cmsEnabled } from "@/server/cms/public";
import { publishDraft, readDocument, restorePublished, saveDraft } from "@/server/cms/store";

export type SeasonMediaEditorState = {
  record: Awaited<ReturnType<typeof readDocument<"season-media">>>;
  media: Awaited<ReturnType<typeof readDocument<"media">>>;
  message?: string;
  error?: string;
};

function revisionFrom(form: FormData, key: string) {
  const revision = Number(form.get(key));
  if (!Number.isSafeInteger(revision) || revision < 1)
    throw new CmsError("Обновите страницу редактора.");
  return revision;
}

export async function updateSeasonMedia(
  previous: SeasonMediaEditorState,
  form: FormData,
): Promise<SeasonMediaEditorState> {
  try {
    const actor = await requireSiteMutation(true);
    const revision = revisionFrom(form, "revision");
    const command = form.get("command");
    let message: string;
    if (command === "save") {
      const mediaRevision = revisionFrom(form, "mediaRevision");
      const media = await readDocument("media");
      if (media.revision !== mediaRevision)
        throw new CmsError("Медиатека изменилась в другом окне. Обновите страницу перед сохранением.");

      const uploads = parseSiteData("media", JSON.parse(String(form.get("uploads"))));
      const known = new Set(media.draft.items.map(({ id }) => id));
      await saveDraft("season-media", JSON.parse(String(form.get("matrix"))), revision, actor.id, {
        revision: mediaRevision,
        input: { items: [...media.draft.items, ...uploads.items.filter(({ id }) => !known.has(id))] },
      });
      message = "Черновик сезонных изображений сохранён.";
    } else {
      if (!cmsEnabled()) throw new CmsError("Публикация оформления отключена в настройках CMS.");
      if (command === "publish") {
        await publishDraft("season-media", revision, actor.id, { revision: revisionFrom(form, "mediaRevision") });
        message = "Сезонные изображения опубликованы.";
      } else if (command === "restore") {
        await restorePublished("season-media", revision, actor.id);
        message = "Предыдущая редакция сезонных изображений восстановлена.";
      } else {
        throw new CmsError("Неизвестное действие.");
      }
      revalidatePath("/", "layout");
    }
    const [record, media] = await Promise.all([readDocument("season-media"), readDocument("media")]);
    return { record, media, message };
  } catch (error) {
    return {
      record: previous.record,
      media: previous.media,
      error: error instanceof CmsError || error instanceof SiteAccessError
        ? error.message
        : "Не удалось сохранить сезонные изображения. Повторите попытку.",
    };
  }
}
