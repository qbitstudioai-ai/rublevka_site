"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { updateBlogNote } from "@/app/admin/site/blog/actions";
import { BlogArticle } from "@/components/blog/note";
import { blogAdminPath, blogExcerpt, blogPath, emptyBlogContent, formatBlogDate, type BlogBlock, type BlogContent, type BlogPhoto } from "@/content/blog";
import { SeoFields } from "./content-fields";
import type { MediaAsset } from "@/content/media";
import type { BlogCommand, readBlogNote } from "@/server/cms/blog";
import { BlogRichText } from "./blog-rich-text";
import { Field, MoveButtons, moveAt } from "./fields";
import { requestPhotoUpload } from "./photo-upload";

type Assets = Record<string, MediaAsset>;
type EditorRecord = Awaited<ReturnType<typeof readBlogNote>>;
type BlockEntry = { id: number; block: BlogBlock };

function PhotoEntry({ label, photo, assets, update, upload }: {
  label: string; photo?: BlogPhoto; assets: Assets;
  update: (photo?: BlogPhoto) => void; upload: (file: File) => Promise<MediaAsset>;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const asset = photo && assets[photo.id];

  async function add(file: File) {
    setBusy(true);
    setError("");
    try {
      const image = await upload(file);
      update({ id: image.id, alt: photo?.alt ?? "", caption: photo?.caption ?? "" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Загрузка не удалась.");
    } finally {
      setBusy(false);
    }
  }

  return <fieldset className="sa-item sa-stack">
    <legend>{label}</legend>
    {asset && <Image className="blog-image-preview" src={asset.src} alt={photo?.alt ?? ""}
      width={asset.width} height={asset.height} unoptimized />}
    <div className="sa-actions">
      <label className="sa-button sa-file-button" htmlFor={id} aria-live="polite">{busy ? "Загрузка…" : "Загрузить фотографию"}</label>
      <input id={id} className="sa-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif"
        disabled={busy} aria-label={label + " · загрузить"}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void add(file);
          event.currentTarget.value = "";
        }} />
      {photo && <button className="sa-button" type="button" onClick={() => update()}>Убрать фотографию</button>}
    </div>
    {Object.keys(assets).length > 0 && <label className="sa-field">Фотографии этой записки
      <select value={photo?.id ?? ""} onChange={(event) => {
        const source = assets[event.target.value];
        update(source ? { id: source.id, alt: photo?.alt ?? "", caption: photo?.caption ?? "" } : undefined);
      }}>
        <option value="">Выберите фото</option>
        {Object.values(assets).map(({ id: photoId, alt, src }) =>
          <option key={photoId} value={photoId}>{alt || "Фото " + src.split("/").at(-1)?.slice(0, 8)}</option>)}
      </select>
    </label>}
    {photo && <>
      <Field label="Alt-текст" value={photo.alt} maxLength={300} onChange={(alt) => update({ ...photo, alt })} />
      <Field label="Подпись фотографии" value={photo.caption} maxLength={600} onChange={(caption) => update({ ...photo, caption })} />
    </>}
    {error && <p className="sa-error" role="alert">{error}</p>}
  </fieldset>;
}

export function BlogEditor({ initial, assets: initialAssets, signature }: {
  initial: EditorRecord; assets: Assets; signature: string;
}) {
  const router = useRouter();
  const [record, setRecord] = useState(initial);
  const [draft, setDraft] = useState<BlogContent>(initial?.draft ?? emptyBlogContent);
  const [blocks, setBlocks] = useState<BlockEntry[]>(() => (draft.blocks.length ? draft.blocks : [{ kind: "paragraph" as const, text: [] }])
    .map((block, id) => ({ id, block })));
  const nextId = useRef(blocks.length);
  const [gallery, setGallery] = useState<(BlogPhoto | undefined)[]>(draft.gallery);
  const [assets, setAssets] = useState(initialAssets);
  const [preview, setPreview] = useState(false);
  const [previewTitle, setPreviewTitle] = useState<string>();
  const [pending, setPending] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const content = {
    ...draft,
    blocks: blocks.map(({ block }) => block).filter((block) => block.kind === "photo" ||
      (block.kind === "list" ? block.items.flat() : block.text).some(({ text }) => text.trim())),
    gallery: gallery.filter((photo): photo is BlogPhoto => !!photo),
  };
  const dirty = JSON.stringify(content) !== JSON.stringify(record?.draft ?? emptyBlogContent);
  const previewHeading = useRef<HTMLDivElement>(null);
  const frozen = pending || uploads > 0 || Boolean(record?.deleted);

  useEffect(() => {
    if (!dirty) return;
    const question = "Выйти из редактора? Несохранённые изменения будут потеряны.";
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const editorUrl = location.href;
    const armBackGuard = () => history.pushState({ ...history.state, rublevkaBlogEditor: editorUrl }, "", editorUrl);
    if (history.state?.rublevkaBlogEditor !== editorUrl) armBackGuard();
    const back = () => {
      if (location.href !== editorUrl || history.state?.rublevkaBlogEditor === editorUrl) return;
      if (window.confirm(question)) history.back();
      else armBackGuard();
    };
    const link = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (anchor instanceof HTMLAnchorElement && !anchor.target && anchor.getAttribute("aria-haspopup") !== "dialog" && anchor.href !== location.href &&
        !window.confirm(question)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const submit = (event: SubmitEvent) => {
      if (!window.confirm(question)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("popstate", back);
    document.addEventListener("click", link, true);
    document.addEventListener("submit", submit, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("popstate", back);
      document.removeEventListener("click", link, true);
      document.removeEventListener("submit", submit, true);
    };
  }, [dirty]);

  async function upload(file: File) {
    setUploads((count) => count + 1);
    try {
      const asset = await requestPhotoUpload(file, blogAdminPath + "/media/upload");
      setAssets((current) => ({ ...current, [asset.id]: asset }));
      return asset;
    } finally {
      setUploads((count) => count - 1);
    }
  }

  function addBlock(block: BlogBlock) {
    const id = nextId.current++;
    setBlocks((current) => [...current, { id, block }]);
  }

  function updateBlock(id: number, block: BlogBlock) {
    setBlocks((current) => current.map((entry) => entry.id === id ? { id, block } : entry));
  }

  async function run(command: BlogCommand, historyId?: string) {
    const deleting = command === "delete";
    if (deleting && !window.confirm("Удалить записку? Она исчезнет с сайта.")) return;
    if (dirty && (command === "restore" || command === "unpublish") &&
      !window.confirm("Продолжить? Несохранённые изменения будут потеряны.")) return;
    setPending(true);
    setMessage(undefined);
    try {
      const result = await updateBlogNote(command, { id: record?.id, revision: record?.revision, content, historyId, confirmed: deleting });
      if ("error" in result && result.error) { setMessage({ text: result.error, error: true }); return; }
      if (!result.record) { setMessage({ text: "Не удалось открыть сохранённую записку.", error: true }); return; }
      const saved = result.record;
      setRecord(saved);
      setDraft(saved.draft);
      setBlocks(saved.draft.blocks.map((block) => ({ id: nextId.current++, block })));
      setGallery(saved.draft.gallery);
      if (result.assets) setAssets((current) => ({ ...current, ...result.assets }));
      if (command === "restore") setPreview(false);
      if (!record) router.replace(blogAdminPath + "/" + saved.id);
      const feedback = { save: "Черновик сохранён.", publish: "Записка опубликована.", unpublish: "Записка снята с публикации.", delete: "Записка удалена.", restore: "Редакция восстановлена как черновик." };
      setMessage({ text: feedback[command] });
    } catch {
      setMessage({ text: "Изменения не удалось сохранить. Повторите попытку.", error: true });
    } finally {
      setPending(false);
    }
  }

  return <div className="sa-stack blog-editor">
    <div className="sa-actions">
      <button type="button" className="sa-button" aria-expanded={preview} aria-controls="blog-editor-preview"
        onClick={() => {
          setPreview(!preview);
          if (!preview) {
            setPreviewTitle(draft.title);
            void import("@/content/blog-headings")
              .then(({ formattedBlogHeading }) => setPreviewTitle(formattedBlogHeading(draft.title)))
              .catch(() => { /* The unformatted title remains available. */ });
            requestAnimationFrame(() => previewHeading.current?.focus());
          }
        }}>{preview ? "Вернуться к редактору" : "Предпросмотр"}</button>
      <button type="button" className="sa-button" disabled={frozen} onClick={() => void run("save")}>Сохранить черновик</button>
      <button type="button" className="sa-button sa-button-primary" disabled={frozen || !draft.title.trim()}
        onClick={() => void run("publish")}>Опубликовать</button>
      <span className="sa-status">{record?.deleted ? "Удалена" : record?.visible ? "Опубликовано" : "Черновик"}</span>
      {record?.slug && record.visible && <Link className="sa-button" href={blogPath + "/" + record.slug}>Открыть запись</Link>}
    </div>
    {dirty && <p className="sa-warning">Есть несохранённые изменения.</p>}
    {message && <p className={message.error ? "sa-error" : "sa-success"} role={message.error ? "alert" : "status"}>{message.text}</p>}
    <div id="blog-editor-preview" hidden={!preview} ref={previewHeading} tabIndex={-1}>
      {preview && <div className="guest-guide storybook guide-blog blog-admin-preview">
        <BlogArticle content={content} displayTitle={previewTitle} assets={assets} date={record?.publishedAt} signature={signature} />
      </div>}
    </div>
    <fieldset className="sa-editor-fields sa-stack" hidden={preview} disabled={frozen}>
      <section className="sa-panel">
        <Field label="Заголовок записки" value={draft.title} maxLength={240} onChange={(title) => setDraft({ ...draft, title })} />
        <h2>Текст записки</h2>
        {blocks.map(({ id, block }, index) => <div className="sa-item sa-stack" key={id}>
          {block.kind === "photo" && <PhotoEntry label="Фото в тексте" photo={block.photo} assets={assets}
            update={(photo) => photo ? updateBlock(id, { kind: "photo", photo }) : setBlocks((current) => current.filter((entry) => entry.id !== id))} upload={upload} />}
          {block.kind === "list" && <>
            <label className="sa-check"><input type="checkbox" checked={block.ordered}
              onChange={(event) => updateBlock(id, { ...block, ordered: event.target.checked })} /> Нумерованный список</label>
            {block.items.map((line, item) => <BlogRichText key={item} label={"Пункт " + (item + 1)} value={line}
              onChange={(text) => updateBlock(id, { ...block, items: block.items.map((old, position) => item === position ? text : old) })} />)}
            <div className="sa-actions">
              <button type="button" className="sa-button" disabled={block.items.length >= 50}
                onClick={() => updateBlock(id, { ...block, items: [...block.items, []] })}>Добавить пункт</button>
              <button type="button" className="sa-button" disabled={block.items.length <= 1}
                onClick={() => updateBlock(id, { ...block, items: block.items.slice(0, -1) })}>Убрать последний пункт</button>
            </div>
          </>}
          {(block.kind === "paragraph" || block.kind === "heading") &&
            <BlogRichText label={block.kind === "heading" ? "Подзаголовок" : "Абзац " + (index + 1)} value={block.text}
              onChange={(text) => updateBlock(id, { ...block, text })} />}
          <div className="sa-actions">
            <MoveButtons index={index} count={blocks.length} name={"Блок " + (index + 1)}
              move={(step) => setBlocks((current) => moveAt(current, index, step))} />
            <button type="button" className="sa-button"
              onClick={() => setBlocks((current) => current.filter((entry) => entry.id !== id))}>Убрать блок</button>
          </div>
        </div>)}
        <div className="sa-actions">
          <button type="button" className="sa-button" onClick={() => addBlock({ kind: "paragraph", text: [] })}>Добавить абзац</button>
          <button type="button" className="sa-button" onClick={() => addBlock({ kind: "heading", text: [] })}>Добавить подзаголовок</button>
          <button type="button" className="sa-button" onClick={() => addBlock({ kind: "list", ordered: false, items: [[]] })}>Добавить список</button>
        </div>
        <PhotoEntry label="Вставить фотографию в текст" assets={assets} upload={upload}
          update={(photo) => { if (photo) addBlock({ kind: "photo", photo }); }} />
      </section>
      <section className="sa-panel">
        <h2>Фотографии записки</h2>
        <PhotoEntry label="Основная фотография" photo={draft.cover ?? undefined} assets={assets} upload={upload}
          update={(cover) => setDraft((current) => ({ ...current, cover: cover ?? null }))} />
        {gallery.map((photo, index) => <div key={index} className="sa-stack">
          <PhotoEntry label={"Дополнительная фотография " + (index + 1)} photo={photo} assets={assets} upload={upload}
            update={(next) => setGallery((current) => next
              ? current.map((photo, position) => index === position ? next : photo)
              : current.filter((_, position) => position !== index))} />
          <div className="sa-actions">
            <MoveButtons index={index} count={gallery.length} name={"Фотография " + (index + 1)}
              move={(step) => setGallery((current) => moveAt(current, index, step))} />
            {!photo && <button type="button" className="sa-button"
              onClick={() => setGallery((current) => current.filter((_, position) => index !== position))}>Убрать поле</button>}
          </div>
        </div>)}
        <button type="button" className="sa-button" disabled={gallery.length >= 30}
          onClick={() => setGallery((current) => [...current, undefined])}>Добавить дополнительную фотографию</button>
      </section>
      <details className="sa-item">
        <summary>Анонс и SEO</summary>
        <div className="sa-stack">
          <p className="sa-warning">При публикации SEO-настроек выходят все сохранённые правки этой записки, включая текст и фотографии.</p>
          <Field label="Анонс для карточки" value={draft.announcement} maxLength={280}
            hint="Если оставить поле пустым, в карточке появится начало записки."
            onChange={(announcement) => setDraft({ ...draft, announcement })} multiline />
          <SeoFields canonical={record?.slug ? blogPath + "/" + record.slug : blogPath}
            fallback={{ title: draft.title, description: blogExcerpt(draft) }} descriptionLimit={300}
            value={{ title: draft.seoTitle, description: draft.seoDescription, indexable: draft.indexable }}
            change={({ title, description, indexable }) => setDraft({ ...draft,
              seoTitle: title ?? "", seoDescription: description ?? "", indexable: indexable ?? draft.indexable })} />
        </div>
      </details>
    </fieldset>
    {record && <section className="sa-panel">
      <h2>Публикация и история</h2>
      <div className="sa-actions">
        {record.visible && <button type="button" className="sa-button" disabled={pending || uploads > 0}
          onClick={() => void run("unpublish")}>Снять с публикации</button>}
        {!record.deleted && <button type="button" className="sa-button" disabled={pending || uploads > 0}
          onClick={() => void run("delete")}>Удалить записку</button>}
      </div>
      <ul className="sa-list">
        {record.history.map(({ id, revision, date, title }) => <li key={id} className="sa-actions">
          <span>Редакция {revision} · {formatBlogDate(date)} · {title || "Без названия"}</span>
          {(revision !== record.revision || record.deleted) && <button type="button" className="sa-button"
            disabled={pending || uploads > 0} onClick={() => void run("restore", id)}>Восстановить редакцию {revision}</button>}
        </li>)}
      </ul>
    </section>}
  </div>;
}
