"use client";

import { useActionState, useState } from "react";
import { updateSeasonMedia, type SeasonMediaEditorState } from "@/app/admin/site/season/media-actions";
import {
  fitsMapSource, mapSizeError, mapSourceSize, seasonalMediaIds, seasonBannerSections, seasonNames,
  type SeasonMediaTarget,
} from "@/content/season-media";
import type { CmsMedia } from "@/server/cms/model";
import { seasons, type Season } from "../../../events-original/lib/shared/season";
import { Field, Status } from "./fields";
import { requestPhotoUpload } from "./photo-upload";
import { PhotosField } from "./photo-field";

export function SeasonMediaEditor({ initial, active, canPublish }: {
  initial: SeasonMediaEditorState;
  active: Season;
  canPublish: boolean;
}) {
  const [state, action, pending] = useActionState(updateSeasonMedia, initial);
  return (
    <MediaForm key={state.record.revision} state={state} active={active} canPublish={canPublish}
      action={action} pending={pending} />
  );
}

function MediaForm({ state, active, action, pending, canPublish }: {
  state: SeasonMediaEditorState;
  active: Season;
  action: (form: FormData) => void;
  pending: boolean;
  canPublish: boolean;
}) {
  const { record, media } = state;
  const [value, setValue] = useState(record.draft);
  const [uploads, setUploads] = useState<CmsMedia[]>([]);
  const [uploading, setUploading] = useState(0);
  const publishedIds = new Set(media.published.items.map(({ id }) => id));
  const savedUploads = media.draft.items.filter(({ id }) => !publishedIds.has(id));
  const items = [...media.published.items, ...savedUploads, ...uploads];
  const mapItems = items.filter(fitsMapSource);
  const draftIds = [...savedUploads, ...uploads].map(({ id }) => id);
  const referenced = seasonalMediaIds(value);
  const newAssets = uploads.filter(({ id }) => referenced.has(id));
  const dirty = JSON.stringify(value) !== JSON.stringify(record.draft);
  const incomplete = newAssets.some(({ name, alt, description }) =>
    !name.trim() || !alt.trim() || !description.trim());
  const busy = pending || uploading > 0;

  async function upload(target: SeasonMediaTarget, file: File) {
    setUploading((count) => count + 1);
    try {
      const asset = await requestPhotoUpload(file);
      if (target === "map" && !fitsMapSource(asset)) throw new Error(mapSizeError);
      if (!items.some(({ id }) => id === asset.id)) {
        const name = file.name.replace(/\.[^.]+$/, "").slice(0, 160);
        setUploads((current) => current.some(({ id }) => id === asset.id)
          ? current : [...current, { ...asset, name: name || asset.name }]);
      }
      return asset.id;
    } finally {
      setUploading((count) => count - 1);
    }
  }

  function slots(target: SeasonMediaTarget, name: string) {
    return (
      <div className="sa-season-grid sa-season-media-grid">
        {seasons.map((season) => {
          const selected = value[target]?.[season];
          const differs = selected !== record.published[target]?.[season];
          const options = target === "map" ? mapItems : items;
          return (
            <section className="sa-season-card sa-season-media-card" key={season}
              aria-label={name + " · " + seasonNames[season]} data-active={season === active || undefined}>
              <strong>{seasonNames[season]}</strong>
              {season === active && <span className="sa-status" data-state="published">Активный сезон</span>}
              {!selected && <span className="sa-hint">Пусто · используется резерв</span>}
              {differs && <span className="sa-hint">Изменено в черновике</span>}
              <PhotosField label="Изображение из медиатеки" value={selected} items={options} draftMedia={draftIds}
                onUpload={(file) => upload(target, file)} uploadLabel="Загрузить файл" optional showOriginal
                onChange={(id) => setValue((current) => {
                  const next = { ...current };
                  const row = { ...next[target] };
                  if (id) row[season] = id;
                  else delete row[season];
                  if (Object.keys(row).length) next[target] = row;
                  else delete next[target];
                  return next;
                })} />
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <form action={action} className="sa-stack" id="seasonal-media">
      <input type="hidden" name="revision" value={record.revision} />
      <input type="hidden" name="mediaRevision" value={media.revision} />
      <input type="hidden" name="matrix" value={JSON.stringify(value)} />
      <input type="hidden" name="uploads" value={JSON.stringify({ items: newAssets })} />
      <fieldset className="sa-season-fields sa-stack" aria-label="Сезонные изображения" disabled={pending}>
        <section className="sa-panel" id="season-banners">
          <div className="sa-item-head"><h2>Сезонные баннеры</h2><Status state={record.state} /></div>
          <p>Рекомендуем 1800 × 1000 px. На широком экране видимая область близка к 2,7:1, на телефоне — к 5:3. Держите главный объект ближе к центру и оставьте место для пергамента слева внизу.</p>
          <p className="sa-hint">JPEG, PNG, WebP или AVIF. Медиатека сохраняет WebP до 1800 px по длинной стороне.</p>
          {Object.entries(seasonBannerSections).map(([target, name], index) => (
            <details className="sa-season-target" key={target} open={index === 0 || undefined}>
              <summary>{name}</summary>
              {slots(target as SeasonMediaTarget, name)}
            </details>
          ))}
        </section>
        <section className="sa-panel" id="season-map">
          <h2>Подложка карты комплекса</h2>
          <p>{mapSourceSize} × {mapSourceSize} px · 1:1 · JPEG, PNG, WebP или AVIF.</p>
          <p className="sa-hint">Совместите границы и ориентиры с <a href="/art/territory/grove-1254.avif" target="_blank" rel="noopener noreferrer">исходной подложкой ↗</a>. Сохраните масштаб, положение, поворот и границы исходного изображения. Подложка выводится целиком в существующей области карты.</p>
          {slots("map", "Подложка карты")}
        </section>
        {newAssets.map((asset) => (
          <section className="sa-panel" key={asset.id}>
            <h2>Сведения о новой фотографии</h2>
            <div className="sa-fields">
              {([
                ["name", "Название", 160], ["alt", "Alt-текст", 300], ["description", "Описание", 1500],
              ] as const).map(([field, label, maxLength]) =>
                <Field key={field} label={label} value={asset[field]} maxLength={maxLength}
                  onChange={(text) => setUploads((current) => current.map((item) =>
                    item.id === asset.id ? { ...item, [field]: text } : item,
                  ))} />
              )}
            </div>
          </section>
        ))}
        <section className="sa-panel" aria-label="Публикация сезонных изображений">
          {state.error && <p className="sa-error" role="alert">{state.error}</p>}
          {state.message && <p className="sa-success" role="status">{state.message}</p>}
          {incomplete && <p className="sa-hint">Заполните сведения о новых фотографиях, чтобы сохранить черновик.</p>}
          {!canPublish && <p className="sa-hint">Публикация отключена. Черновики можно сохранять.</p>}
          <div className="sa-actions">
            <button type="submit" className="sa-button" name="command" value="save"
              disabled={busy || !dirty || incomplete}>Сохранить черновик</button>
            <button type="submit" className="sa-button sa-button-primary" name="command" value="publish"
              disabled={busy || dirty || !canPublish || record.state === "published"}>Опубликовать изображения</button>
            {record.hasPrevious && <button type="submit" className="sa-button" name="command" value="restore"
              disabled={busy || dirty || !canPublish}>Восстановить предыдущие изображения</button>}
          </div>
        </section>
      </fieldset>
    </form>
  );
}
