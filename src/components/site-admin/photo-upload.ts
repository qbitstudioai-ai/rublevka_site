import { cmsPhotoMaxBytes, cmsPhotoMaxPixels, cmsPhotoSizeError } from "@/content/media";
import type { CmsMedia } from "@/server/cms/model";

const uploadTimeoutMs = 90_000;
const uploadError = "Не удалось загрузить фотографию. Повторите попытку.";
const preparationError = "Не удалось подготовить фотографию. Выберите файл JPEG, PNG, WebP или AVIF, который открывается в браузере.";

async function preparePhoto(file: File): Promise<Blob> {
  const fitsByteLimit = file.size <= cmsPhotoMaxBytes;
  const supported = file.type
    ? /^image\/(jpeg|png|webp|avif)$/u.test(file.type)
    : /\.(jpe?g|png|webp|avif)$/iu.test(file.name);
  if (!supported && fitsByteLimit) return file;
  if (!supported) throw new Error(preparationError);

  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file);
  } catch {
    if (fitsByteLimit) return file;
    throw new Error(preparationError);
  }
  try {
    if (fitsByteLimit && photo.width * photo.height <= cmsPhotoMaxPixels) return file;

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error(preparationError);
    try {
      for (const longestEdge of [2400, 1600, 1200]) {
        const scale = Math.min(1, longestEdge / Math.max(photo.width, photo.height));
        canvas.width = Math.max(1, Math.round(photo.width * scale));
        canvas.height = Math.max(1, Math.round(photo.height * scale));
        context.imageSmoothingQuality = "high";
        context.drawImage(photo, 0, 0, canvas.width, canvas.height);
        const compressed = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.94));
        if (compressed && compressed.size > 0 && compressed.size <= cmsPhotoMaxBytes) return compressed;
      }
    } finally {
      canvas.width = canvas.height = 0;
    }
    throw new Error(preparationError);
  } finally {
    photo.close();
  }
}

export async function requestPhotoUpload(file: File, endpoint = "/admin/site/media/upload"): Promise<CmsMedia> {
  const body = await preparePhoto(file);
  const signal = AbortSignal.timeout(uploadTimeoutMs);
  let response: Response;
  let payload: { asset?: CmsMedia; error?: string } | null;
  try {
    response = await fetch(endpoint, { method: "POST", body, signal });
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
