import { cmsPhotoMaxBytes, cmsPhotoSizeError } from "@/content/media";
import type { CmsMedia } from "@/server/cms/model";

const uploadTimeoutMs = 90_000;
const uploadError = "Не удалось загрузить фотографию. Повторите попытку.";

export async function requestPhotoUpload(file: File): Promise<CmsMedia> {
  if (file.size > cmsPhotoMaxBytes) throw new Error(cmsPhotoSizeError);

  const signal = AbortSignal.timeout(uploadTimeoutMs);
  let response: Response;
  let payload: { asset?: CmsMedia; error?: string } | null;
  try {
    response = await fetch("/admin/site/media/upload", { method: "POST", body: file, signal });
    payload = response.status === 413 ? null : await response.json();
  } catch {
    throw new Error(signal.aborted
      ? "Сервер не ответил вовремя. Повторите загрузку или попробуйте файл меньшего размера."
      : uploadError);
  }
  if (response.status === 413) throw new Error(cmsPhotoSizeError);
  if (!response.ok || !payload?.asset) throw new Error(payload?.error ?? uploadError);
  return payload.asset;
}
