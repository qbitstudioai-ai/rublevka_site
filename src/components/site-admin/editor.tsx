"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { sections, type SectionId } from "@/content/sections";
import { extraServicesKey } from "@/content/extra-services";
import { updateSiteContent, type ContentCommand, type EditorSnapshot } from "@/app/admin/site/content-actions";
import type { SiteData, SiteKey } from "@/server/cms/model";
import { replaceMediaFile } from "@/server/cms/media-replacement";
import { BookFields, ContactFields, GuideFields, SeoFields } from "./content-fields";
import { BlogSettingsFields } from "./blog-settings";
import { PartnersFields } from "./partners-fields";
import { ExtraServicesFields } from "./extra-services-fields";
import { Field, Photo, Status } from "./fields";
import { MediaLibrary } from "./media-library";
import { requestPhotoUpload } from "./photo-upload";
import { ContentPreview } from "./preview";
import { mapSearchFallback, rulesSearchFallback } from "@/content/search-fallbacks";

const messages: Record<ContentCommand, string> = {
  save: "Черновик сохранён.",
  submit: "Черновик отправлен на проверку.",
  publish: "Изменения опубликованы.",
  restore: "Предыдущая версия восстановлена.",
};
const date = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "Europe/Volgograd",
});

export function ContentEditor({
  documentKey, initial, mediaInitial, initialMediaLinked, draftMedia, canPublish, canonical, seoOnly, selectedItem, seoPage,
}: {
  documentKey: SiteKey;
  initial: EditorSnapshot;
  mediaInitial: EditorSnapshot;
  initialMediaLinked: boolean;
  draftMedia: string[];
  canPublish: boolean;
  canonical: string;
  seoOnly: boolean;
  selectedItem?: string;
  seoPage?: "karta" | "pravila";
}) {
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial.draft);
  const [savedMedia, setSavedMedia] = useState(mediaInitial);
  const [mediaValue, setMediaValue] = useState(
    () => mediaInitial.draft as SiteData["media"],
  );
  const [mediaLinked, setMediaLinked] = useState(initialMediaLinked);
  const [draftMediaIds, setDraftMediaIds] = useState(draftMedia);
  const [preview, setPreview] = useState(false);
  const [mediaLibraryUploading, setMediaLibraryUploading] = useState(false);
  const [pendingUploads, setPendingUploads] = useState(0);
  const uploading = mediaLibraryUploading || pendingUploads > 0;
  const previewRegion = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState<{ text: string; error?: true }>();
  const [pending, startTransition] = useTransition();
  const mediaDirty = documentKey !== "media" &&
    JSON.stringify(mediaValue) !== JSON.stringify(savedMedia.draft);
  const isDirty = JSON.stringify(value) !== JSON.stringify(saved.draft) || mediaDirty;
  useEffect(() => {
    if (preview) previewRegion.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (!isDirty) return;

    function warnUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function warnNavigation(event: MouseEvent) {
      if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (target && (!target.target || target.target === "_self") &&
          !target.getAttribute("href")?.startsWith("#") &&
          !window.confirm("Изменения ещё не сохранены. Покинуть редактор?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    function warnSignOut(event: SubmitEvent) {
      if (event.target instanceof HTMLFormElement && event.target.closest(".sa-account") &&
          !window.confirm("Изменения ещё не сохранены. Выйти из панели?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warnUnload);
    window.document.addEventListener("click", warnNavigation, true);
    window.document.addEventListener("submit", warnSignOut, true);
    return () => {
      window.removeEventListener("beforeunload", warnUnload);
      window.document.removeEventListener("click", warnNavigation, true);
      window.document.removeEventListener("submit", warnSignOut, true);
    };
  }, [isDirty]);

  function run(command: ContentCommand) {
    if (command === "restore" && !window.confirm(
      saved.state === "published"
        ? "Вернуть предыдущую опубликованную версию на сайт?"
        : "Вернуть предыдущую версию на сайт? Сохранённый черновик останется в редакторе.",
    )) return;
    setMessage(undefined);
    startTransition(async () => {
      try {
        const relatedMedia = documentKey !== "media" && (mediaDirty || mediaLinked)
          ? {
              revision: savedMedia.revision,
              data: command === "save" ? mediaValue : undefined,
            }
          : undefined;
        const response = await updateSiteContent(
          documentKey,
          command,
          saved.revision,
          command === "save" ? value : undefined,
          relatedMedia,
        );
        if ("error" in response) {
          setMessage({ text: response.error, error: true });
          return;
        }
        setSaved(response.snapshot);
        setValue(response.snapshot.draft);
        if (response.mediaSnapshot) {
          setSavedMedia(response.mediaSnapshot);
          setMediaValue(response.mediaSnapshot.draft as SiteData["media"]);
          setMediaLinked(command !== "publish" && command !== "restore");
          if (command === "publish" || command === "restore") {
            setDraftMediaIds([]);
          }
        }
        setMessage({ text: messages[command] });
      } catch {
        setMessage({ text: "Не удалось связаться с сервером. Повторите попытку.", error: true });
      }
    });
  }

  const currentMedia = documentKey === "media"
    ? value as SiteData["media"]
    : mediaValue;
  async function uploadPhoto(file: File, currentId?: string) {
    setPendingUploads((count) => count + 1);
    try {
      const uploaded = await requestPhotoUpload(file);
      const existing = currentId
        ? currentMedia.items.find((item) => item.id === currentId)
        : undefined;
      const asset = existing
        ? replaceMediaFile(existing, uploaded)
        : documentKey === "banketnye-zaly"
          ? { ...uploaded, name: file.name.slice(0, 160) || uploaded.name }
          : uploaded;
      const update = (media: SiteData["media"]): SiteData["media"] => ({
        ...media,
        items: existing
          ? media.items.map((item) => item.id === existing.id ? asset : item)
          : media.items.some((item) => item.id === asset.id)
            ? media.items
            : [...media.items, asset],
      });
      if (documentKey === "media") {
        setValue((current) => update(current as SiteData["media"]));
      } else {
        setMediaValue(update);
        setMediaLinked(true);
      }
      setDraftMediaIds((current) => current.includes(asset.id)
        ? current
        : [...current, asset.id]);
      return asset.id;
    } finally {
      setPendingUploads((count) => count - 1);
    }
  }

  const currentDraftMedia = new Set(draftMediaIds);
  for (const item of currentMedia.items) {
    const savedItem = (savedMedia.draft as SiteData["media"]).items.find(
      (candidate) => candidate.id === item.id,
    );
    if (!savedItem || JSON.stringify(savedItem) !== JSON.stringify(item)) {
      currentDraftMedia.add(item.id);
    }
  }
  const photos = {
    items: currentMedia.items,
    draftMedia: [...currentDraftMedia],
    uploadPhoto: (documentKey === "blog" || documentKey === "partnery" || documentKey === extraServicesKey)
      ? (file: File) => uploadPhoto(file) : uploadPhoto,
  };
  const section = Object.hasOwn(sections, documentKey) ? documentKey as SectionId : null;
  const metadata = section ? value as SiteData[SectionId] : null;
  const currentStatus = saved.state;
  const savedPhotoIds = new Set((savedMedia.draft as SiteData["media"]).items.map((item) => item.id));
  const newPhotos = documentKey !== "media"
    ? mediaValue.items.filter((photo) => !savedPhotoIds.has(photo.id))
    : [];
  function editPhotoText(id: string, field: "name" | "description" | "alt", text: string) {
    setMediaValue((media) => ({
      ...media, items: media.items.map((photo) => photo.id === id ? { ...photo, [field]: text } : photo),
    }));
  }
  return (
    <div className="sa-grid">
      <div className="sa-stack">
        <a className="sa-button sa-mobile-jump" href="#site-publish">К публикации ↓</a>
        {preview && (
          <div ref={previewRegion} tabIndex={-1}>
            <ContentPreview document={documentKey} data={value} media={currentMedia.items} seoOnly={seoOnly} />
          </div>
        )}
        <fieldset className="sa-editor-fields sa-stack" disabled={pending}>
          {!seoOnly && documentKey === "book" && (
            <BookFields value={value as SiteData["book"]} change={setValue} {...photos} />
          )}
          {!seoOnly && documentKey === "contacts" && (
            <ContactFields value={value as SiteData["contacts"]} change={setValue} />
          )}
          {!seoOnly && documentKey === "media" && (
            <MediaLibrary value={value as SiteData["media"]} draftMedia={[...currentDraftMedia]}
              uploading={uploading} setUploading={setMediaLibraryUploading}
              uploadPhoto={uploadPhoto}
              change={(update) => setValue((current) =>
                typeof update === "function" ? update(current as SiteData["media"]) : update
              )} />
          )}
          {!seoOnly && documentKey === "blog" && (
            <BlogSettingsFields value={value as SiteData["blog"]}
              change={(next) => setValue((current) => ({ ...current, ...next }))} {...photos} />
          )}
          {!seoOnly && documentKey === "partnery" && (
            <PartnersFields value={value as SiteData["partnery"]} change={(update) =>
              setValue((current) => update(current as SiteData["partnery"]))} {...photos} />
          )}
          {!seoOnly && documentKey === extraServicesKey && (
            <ExtraServicesFields value={value as SiteData[typeof extraServicesKey]} change={(update) =>
              setValue((current) => update(current as SiteData[typeof extraServicesKey]))} {...photos} />
          )}
          {!seoOnly && section && metadata && (
            <GuideFields section={section} value={metadata} change={(update) => setValue((current) =>
              typeof update === "function" ? update(current as SiteData[SectionId]) : update)}
              selectedItem={selectedItem} {...photos} />
          )}
          {newPhotos.length > 0 && (
            <section className="sa-panel sa-stack" id="new-photo-details" aria-labelledby="new-photo-heading">
              <h2 id="new-photo-heading">Новые фотографии</h2>
              <p>Для сохранения черновика заполните три поля у каждой фотографии.</p>
              {newPhotos.map((photo) => (
                <fieldset key={photo.id} className="sa-stack">
                  <legend>{photo.name || "Новая фотография"}</legend>
                  <Photo asset={photo} small />
                  <Field label="Название фотографии" value={photo.name} maxLength={160}
                    onChange={(text) => editPhotoText(photo.id, "name", text)} />
                  <Field label="Описание фотографии" value={photo.description} maxLength={1500} multiline
                    onChange={(text) => editPhotoText(photo.id, "description", text)} />
                  <Field label="Alt-текст" value={photo.alt} maxLength={300} hint="Коротко опишите, что видно на фотографии."
                    onChange={(text) => editPhotoText(photo.id, "alt", text)} />
                </fieldset>
              ))}
            </section>
          )}
          {seoOnly && selectedItem && metadata?.items.filter(({ id }) => id === selectedItem).map((item) =>
            <SeoFields key={item.id} canonical={canonical} value={item.seo ?? {}}
              fallback={{ title: item.name, description: item.publicDescription || item.description }}
              change={(seo) => setValue({ ...metadata, items: metadata.items.map((row) =>
                row.id === item.id ? { ...row, seo } : row) })} />)}
          {seoPage && <SeoFields canonical={canonical}
            fallback={seoPage === "karta" ? mapSearchFallback : rulesSearchFallback}
            value={(value as SiteData["contacts"])[seoPage === "karta" ? "mapSeo" : "rulesSeo"] ?? {}}
            change={(seo) => setValue({ ...value, [seoPage === "karta" ? "mapSeo" : "rulesSeo"]: seo })} />}
          {(!seoOnly || !selectedItem) && (metadata || documentKey === "book" || documentKey === "partnery" || documentKey === "blog") && (() => {
            const page = metadata ?? value as SiteData["book"] | SiteData["partnery"] | SiteData["blog"];
            return <SeoFields canonical={canonical} value={page.seo ?? {}} fallback={page}
              change={(seo) => setValue({ ...page, seo })} />;
          })()}
        </fieldset>
      </div>
      <aside id="site-publish" className="sa-panel sa-publish sa-stack" aria-label="Публикация">
        <h2>Публикация</h2>
        {(seoOnly || metadata || documentKey === "book" || documentKey === "partnery" || documentKey === "blog" ||
          documentKey === "contacts" || documentKey === extraServicesKey) && (
          <p className="sa-warning">
            Публикуется весь сохранённый черновик документа. Вместе с SEO-настройками на сайт попадут все сохранённые правки текста, фотографий и других карточек этого документа. Проверьте черновик целиком перед публикацией.
          </p>
        )}
        {newPhotos.length > 0 && <a className="sa-button" href="#new-photo-details">К полям новых фотографий</a>}
        <Status state={currentStatus} />
        {saved.publishedAt && <p className="sa-hint">На сайте с {date.format(new Date(saved.publishedAt))}</p>}
        {isDirty && <p className="sa-warning" role="status">Есть несохранённые изменения</p>}
        {!isDirty && mediaLinked && <p className="sa-warning" role="status">Есть неопубликованные изменения фотографий</p>}
        {message && <p role={message.error ? "alert" : "status"} className={message.error ? "sa-error" : "sa-success"}>
          {message.text}
        </p>}
        {!!metadata?.items.length && !seoOnly && <a href="#site-objects" className="sa-button">К карточкам объектов</a>}
        {documentKey !== "media" && !seoOnly && <button className="sa-button" type="button"
          aria-pressed={preview} onClick={() => setPreview(!preview)}>
          {preview ? "Скрыть предпросмотр" : "Предпросмотр"}
        </button>}
        <button className={canPublish && !isDirty && currentStatus !== "published" ? "sa-button" : "sa-button sa-button-primary"}
          type="button" disabled={pending || uploading || !isDirty} onClick={() => run("save")}>Сохранить черновик</button>
        {!canPublish && <button className="sa-button" type="button"
          disabled={pending || uploading || isDirty || currentStatus !== "draft"} onClick={() => run("submit")}>Отправить на проверку</button>}
        {canPublish && <>
          <button className="sa-button sa-button-primary" type="button"
            disabled={pending || uploading || isDirty || (currentStatus === "published" && !mediaLinked)} onClick={() => run("publish")}>Опубликовать</button>
          {saved.hasPrevious && <button className="sa-button" type="button"
            disabled={pending || uploading || isDirty} onClick={() => run("restore")}>
            Восстановить предыдущую версию
          </button>}
        </>}
        {!canPublish && <p className="sa-hint">Публикацию выполняет администратор.</p>}
      </aside>
    </div>
  );
}
