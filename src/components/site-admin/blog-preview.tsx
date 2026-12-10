"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { BlogArticle } from "@/components/blog/note";
import { blogBanner, blogSettings, type BlogNote } from "@/content/blog";
import { mediaCatalog, type MediaId } from "@/content/media";
import { Field, Status } from "./fields";

const photos = [
  "book-golden-grove", "oak-forest", "woodland-path", "house-oaks", "book-events-banquet", "gazebo-oaks",
] as const;

function PhotoChoice({ label, value, onChange }: {
  label: string;
  value?: MediaId;
  onChange: (photo?: MediaId) => void;
}) {
  return (
    <label className="sa-field">{label}
      <select value={value ?? ""} onChange={(event) => onChange(photos.find((photo) => photo === event.target.value))}>
        <option value="">Без фотографии</option>
        {photos.map((photo) => <option key={photo} value={photo}>{mediaCatalog[photo].alt}</option>)}
      </select>
    </label>
  );
}

function BlogSettingsFields({ settings, setSettings }: {
  settings: typeof blogSettings;
  setSettings: Dispatch<SetStateAction<typeof blogSettings>>;
}) {
  const update = (key: keyof typeof settings, value: string) => setSettings((current) => ({ ...current, [key]: value }));
  return (
    <section className="sa-panel">
      <h2>Настройки страницы</h2>
      <Field label="Заголовок страницы" value={settings.title} onChange={(value) => update("title", value)} />
      <Field label="Подзаголовок" value={settings.subtitle} onChange={(value) => update("subtitle", value)} />
      <label className="sa-field">Фотография баннера
        <select defaultValue={blogBanner.id}>
          <option value={blogBanner.id}>{blogBanner.alt}</option>
          {photos.map((photo) => <option key={photo} value={photo}>{mediaCatalog[photo].alt}</option>)}
        </select>
      </label>
      <Field label="Вступительное описание" value={settings.intro} onChange={(value) => update("intro", value)} multiline />
      <Field label="Подпись Хозяйки" value={settings.signature} onChange={(value) => update("signature", value)} />
      <h3>SEO страницы</h3>
      <Field label="SEO-заголовок" value={settings.seoTitle} onChange={(value) => update("seoTitle", value)} />
      <Field label="SEO-описание" value={settings.seoDescription} onChange={(value) => update("seoDescription", value)} multiline />
    </section>
  );
}

export function BlogEditorPreview({ initial }: { initial: BlogNote }) {
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.paragraphs.join("\n\n"));
  const [cover, setCover] = useState<MediaId | undefined>(initial.photos[0]);
  const [gallery, setGallery] = useState<MediaId | undefined>(initial.photos[1]);
  const [settings, setSettings] = useState(blogSettings);
  const [preview, setPreview] = useState(false);
  const [state, setState] = useState<"draft" | "review" | "published">("draft");
  const [feedback, setFeedback] = useState("");
  const note: BlogNote = {
    ...initial,
    title: title.trim() || "Записка без названия",
    paragraphs: body.split(/\n\s*\n/u).map((paragraph) => paragraph.trim()).filter(Boolean),
    photos: [cover, gallery].filter((photo, index, all): photo is MediaId => Boolean(photo) && all.indexOf(photo) === index),
  };
  const ready = Boolean(title.trim() && body.trim());

  return (
    <div className="sa-stack">
      <div className="sa-actions">
        <button className="sa-button" type="button" aria-expanded={preview} aria-controls="blog-editor-preview"
          onClick={() => { setPreview(!preview); setFeedback(""); }}>
          {preview ? "Вернуться к редактору" : "Предпросмотр"}
        </button>
        <button className="sa-button" type="button" onClick={() => {
          setState("draft");
          setFeedback("Показано состояние сохранённого черновика.");
        }}>Сохранить черновик</button>
        <button className="sa-button sa-button-primary" type="button" disabled={!ready}
          onClick={() => { setState("published"); setFeedback("Показано состояние опубликованной записки."); }}>
          Опубликовать
        </button>
        <Status state={state} />
      </div>
      <p className="sa-hint" role="status">{feedback}</p>
      <div id="blog-editor-preview" hidden={!preview}>
        {preview && <div className="guest-guide storybook guide-blog blog-admin-preview">
          <BlogArticle note={note} signature={settings.signature} />
        </div>}
      </div>
      <div className="sa-stack" hidden={preview}>
        <section className="sa-panel">
          <Field label="Заголовок записки" value={title} onChange={setTitle} />
          <Field label="Текст записки" value={body} onChange={setBody} multiline hint="Разделяйте абзацы пустой строкой." />
          <div className="sa-fields">
            <PhotoChoice label="Основная фотография" value={cover} onChange={setCover} />
            <PhotoChoice label="Дополнительная фотография" value={gallery} onChange={setGallery} />
          </div>
        </section>
        <details className="sa-item">
          <summary>Настройки страницы и SEO</summary>
          <BlogSettingsFields settings={settings} setSettings={setSettings} />
        </details>
      </div>
    </div>
  );
}
