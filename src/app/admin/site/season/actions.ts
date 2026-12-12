"use server";

import { revalidatePath } from "next/cache";
import { requireSiteMutation, SiteAccessError } from "@/server/cms/auth";
import { CmsError } from "@/server/cms/model";
import { cmsEnabled } from "@/server/cms/public";
import { publishDraft, readDocument, restorePublished, saveDraft } from "@/server/cms/store";

export type SeasonEditorState = {
  record: Awaited<ReturnType<typeof readDocument<"season">>>;
  message?: string;
  error?: string;
};

export async function updateSeason(
  previous: SeasonEditorState,
  form: FormData,
): Promise<SeasonEditorState> {
  try {
    const actor = await requireSiteMutation(true);
    const revision = Number(form.get("revision"));
    if (!Number.isSafeInteger(revision) || revision < 1) {
      return { record: previous.record, error: "Обновите страницу редактора." };
    }
    const command = form.get("command");
    if (command !== "save" && command !== "publish" && command !== "restore") {
      return { record: previous.record, error: "Неизвестное действие." };
    }
    if (command !== "save" && !cmsEnabled()) {
      return { record: previous.record, error: "Публикация оформления отключена в настройках CMS." };
    }

    if (command === "save") {
      const mode = form.get("mode");
      const season = form.get("season");
      const input = mode === "auto" && season === null ? { mode } : { mode, season };
      await saveDraft("season", input, revision, actor.id);
    } else {
      const publish = command === "publish" ? publishDraft : restorePublished;
      await publish("season", revision, actor.id);
      revalidatePath("/", "layout");
    }
    const messages = {
      save: "Черновик сохранён.",
      publish: "Оформление опубликовано.",
      restore: "Предыдущее оформление восстановлено.",
    };
    return { record: await readDocument("season"), message: messages[command] };
  } catch (error) {
    return {
      record: previous.record,
      error: error instanceof SiteAccessError || error instanceof CmsError
        ? error.message
        : "Не удалось сохранить оформление. Повторите попытку.",
    };
  }
}
