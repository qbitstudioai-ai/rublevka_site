import type { CmsBlogSettings, CmsMedia } from "@/server/cms/model";
import { Field } from "./fields";
import { PhotosField } from "./photo-field";

export function BlogSettingsFields({ value, change, items, draftMedia, uploadPhoto }: {
  value: CmsBlogSettings; change: (value: Partial<CmsBlogSettings>) => void;
  items: CmsMedia[]; draftMedia: string[]; uploadPhoto: (file: File) => Promise<string>;
}) {
  return <section className="sa-panel">
    <h2>Страница блога</h2>
    <Field label="Заголовок страницы" value={value.heading} maxLength={180} onChange={(heading) => change({ heading })} />
    <Field label="Подзаголовок" value={value.subtitle} maxLength={300} onChange={(subtitle) => change({ subtitle })} />
    <PhotosField label="Фотография баннера" value={value.photo} onChange={(photo) => change({ photo })}
      items={items} draftMedia={draftMedia} onUpload={uploadPhoto} optional />
    <Field label="Вступительное описание" value={value.intro} maxLength={8000} onChange={(intro) => change({ intro })} multiline />
    <Field label="Подпись Хозяйки" value={value.signature} maxLength={300} onChange={(signature) => change({ signature })} />
    <Field label="Текст пустого блога" value={value.empty} maxLength={800} onChange={(empty) => change({ empty })} multiline />
  </section>;
}
