"use client";

import { useId, useState } from "react";
import type { CmsMedia } from "@/server/cms/model";
import { adminPhotoSource, Photo } from "./fields";

export function PhotosField({
  label,
  value,
  onChange,
  items,
  draftMedia,
  onUpload,
  optional = false,
  showOriginal = false,
  uploadLabel = "Выбрать фото",
  multiple = false,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  items: readonly CmsMedia[];
  draftMedia: string[];
  onUpload: (file: File, currentId?: string) => Promise<string>;
  optional?: boolean;
  showOriginal?: boolean;
  uploadLabel?: string;
  multiple?: boolean;
}) {
  const id = useId();
  const uploadId = id + "-upload";
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string>();
  const asset = items.find((photo) => photo.id === value);

  async function upload(files: File[]) {
    setUploading(true);
    setError(undefined);
    for (const file of files) {
      try {
        onChange(await onUpload(file, value));
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : "Не удалось загрузить фотографию.";
        setError((current) => multiple
          ? [current, `${file.name} — ${message}`].filter(Boolean).join(" ")
          : message);
      }
    }
    setUploading(false);
  }

  return (
    <div className="sa-stack">
      <div className="sa-field">
        <label htmlFor={id}>{label}</label>
        <select
          id={id}
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="" disabled={!optional}>
            {optional ? "Без фото" : "Выберите фото"}
          </option>
          {items.map((photo) => (
            <option key={photo.id} value={photo.id}>
              {photo.name}
              {draftMedia.includes(photo.id) ? " · черновик" : ""}
            </option>
          ))}
        </select>
      </div>
      {asset && <Photo asset={asset} small />}
      <div className="sa-actions">
        <label className="sa-button sa-file-button" htmlFor={uploadId}>
          <span aria-live="polite">
            {uploading ? "Загрузка…" : uploadLabel}
          </span>
        </label>
        <input
          className="sa-file-input"
          id={uploadId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple={multiple}
          disabled={uploading}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length) void upload(files);
            event.target.value = "";
          }}
        />
        {showOriginal && asset && (
          <a className="sa-button" href={adminPhotoSource(asset)} target="_blank" rel="noopener noreferrer">
            Полный размер ↗
          </a>
        )}
        {optional && value && (
          <button className="sa-button" type="button" onClick={() => onChange("")}>
            Убрать фото
          </button>
        )}
      </div>
      {error && (
        <p className="sa-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
