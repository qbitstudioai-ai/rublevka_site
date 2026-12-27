import type { SiteData } from "@/server/cms/model";
import type { ManifestoChapter } from "@/content/home";
import { getGuideBanner, guideBannerLimits } from "@/content/guide-banner";
import { Fragment, useId, type Dispatch, type SetStateAction } from "react";
import { isObjectGuideSection, sectionIds, sections, type SectionId } from "@/content/sections";
import { Field, MoveButtons, moveAt } from "./fields";
import { PhotosField } from "./photo-field";
import { ASSISTANT_KNOWLEDGE_HINT, ASSISTANT_KNOWLEDGE_LABEL, ASSISTANT_KNOWLEDGE_LIMIT } from "../../../events-original/lib/shared/assistant-knowledge";
import { searchMetadata, type SearchOverrides } from "../../../events-original/lib/shared/search-metadata";

type SpareMedia = {
  items: Readonly<SiteData["media"]["items"]>;
  draftMedia: string[];
  uploadPhoto: (file: File, currentId?: string) => Promise<string>;
};
type Change<T> = { value: T; change: (value: T) => void };
type Guide = SiteData[SectionId];
type Book = SiteData["book"];
type Contacts = SiteData["contacts"];

const lodgingNumbers = [
  { key: "standardCapacity", label: "Стандартная вместимость", min: 1, max: 100, hint: "Гостей без дополнительных мест." },
  { key: "maximumCapacity", label: "Максимальная вместимость", min: 1, max: 100, hint: "Гостей с учётом всех дополнительных мест." },
  { key: "extraBeds", label: "Максимум дополнительных мест", min: 0, max: 100, hint: "Разница между максимальной и стандартной вместимостью." },
  { key: "extraBedPriceRub", label: "Стоимость дополнительного места", min: 0, max: 1000000, hint: "Рублей за одно место в сутки." },
  { key: "unitCount", label: "Количество объектов категории", min: 0, max: 10000, hint: "Общее число номеров или домов. Доступность на даты здесь не указывается." },
  { key: "adults", label: "Количество взрослых", min: 1, max: 100, hint: "Если указаны взрослые и дети, их сумма должна укладываться в общую вместимость." },
  { key: "children", label: "Количество детей", min: 0, max: 100 },
  { key: "bedrooms", label: "Количество спален", min: 0, max: 100 },
  { key: "beds", label: "Стандартные спальные места", min: 0, max: 100, hint: "Число мест без дополнительных, в пределах стандартной вместимости." },
] as const satisfies readonly { key: string; label: string; min: number; max: number; hint?: string }[];

type Lodging = NonNullable<Guide["items"][number]["lodging"]>;

function LodgingFields({ value, change }: { value?: Lodging; change: (value: Lodging) => void }) {
  const id = useId();
  return (
    <>
      <p className="sa-hint" id={id}>Неуточнённые значения оставьте пустыми.</p>
      <div className="sa-fields">
        {lodgingNumbers.map((field) => {
          const { key, label, min, max } = field;
          const inputId = id + "-" + key;
          const hint = "hint" in field ? field.hint : undefined;
          return (
            <div className="sa-field" key={key}>
              <label htmlFor={inputId}>{label}</label>
              <input id={inputId} type="number" min={min} max={max} step={1}
                aria-describedby={hint ? `${id} ${inputId}-hint` : id}
                value={value?.[key] ?? ""}
                onChange={(event) => change({
                  ...value, [key]: event.target.value === "" ? undefined : event.target.valueAsNumber,
                })} />
              {hint && <small id={inputId + "-hint"}>{hint}</small>}
            </div>
          );
        })}
        <Field label="Удобства" value={value?.amenities} multiline
          onChange={(amenities) => change({ ...value, amenities })} />
        <Field label="Ограничения" value={value?.restrictions} multiline
          onChange={(restrictions) => change({ ...value, restrictions })} />
      </div>
    </>
  );
}

export function AssistantKnowledgeField({ value, onChange }: { value?: string; onChange: (value: string) => void }) {
  return <Field label={ASSISTANT_KNOWLEDGE_LABEL} hint={ASSISTANT_KNOWLEDGE_HINT}
    multiline maxLength={ASSISTANT_KNOWLEDGE_LIMIT} value={value} onChange={onChange} />;
}

export function SeoFields({
  value, change, canonical, fallback, descriptionLimit = 320,
}: Change<SearchOverrides> & { canonical: string; fallback: { title: string; description?: string; indexable?: boolean }; descriptionLimit?: number }) {
  const snippet = searchMetadata(value, fallback);
  return (
    <section className="sa-panel">
      <h2>Поисковая выдача</h2>
      <Field label="SEO-заголовок" value={value.title} maxLength={160} onChange={(title) => change({ ...value, title })}
        hint={`${[...(value.title ?? "")].length} симв. Рекомендуется около 50–60.`} />
      <Field label="SEO-описание" multiline value={value.description} maxLength={descriptionLimit}
        hint={`${[...(value.description ?? "")].length} симв. Рекомендуется до 160.`}
        onChange={(description) => change({ ...value, description })} />
      <label className="sa-check">
        <input type="checkbox" checked={value.indexable ?? fallback.indexable ?? true}
          onChange={(event) => change({ ...value, indexable: event.target.checked })} />
        Разрешить индексацию после официального запуска
      </label>
      <p className="sa-hint">Глобальный запрет на staging действует при любом выборе. Для карточек также действует запрет родительского раздела.</p>
      <p className="sa-hint">Пустые поля используют опубликованные значения страницы. Предпросмотр показывает текущий черновик. Поисковая система может сформировать другой сниппет.</p>
      <div aria-label="Примерный поисковый сниппет">
        <p><code>{canonical}</code></p>
        <p><strong>{snippet.title}</strong></p>
        <p>{snippet.description}</p>
      </div>
    </section>
  );
}

export function GalleryFields({ gallery, update, items, draftMedia, uploadPhoto, multiple = false }: SpareMedia & {
  gallery: string[]; update: (edit: (current: string[]) => string[]) => void;
  multiple?: boolean;
}) {
  const available = items.filter(({ id }) => !gallery.includes(id));
  return (
    <>
      {gallery.length > 0 && <div className="sa-gallery">
        {gallery.map((id, index) => {
          const asset = items.find((photo) => photo.id === id);
          return (
            <div className="sa-media-card" key={id}>
              <PhotosField label={`Фотография ${index + 1}`} value={id}
                items={items.filter((photo) => photo.id === id || !gallery.includes(photo.id))}
                draftMedia={draftMedia} onUpload={(file) => uploadPhoto(file)}
                onChange={(photo) => update((current) =>
                  current.includes(photo) ? current : current.map((entry) => entry === id ? photo : entry))} />
              <MoveButtons name={asset?.name ?? id} index={index} count={gallery.length}
                move={(step) => update((current) => {
                  const position = current.indexOf(id);
                  return position < 0 ? current : moveAt(current, position, step);
                })} />
              <button type="button" className="sa-button"
                onClick={() => update((current) => current.filter((entry) => entry !== id))}>
                Убрать из галереи
              </button>
            </div>
          );
        })}
      </div>}
      <PhotosField label="Добавить фотографию из медиатеки" value=""
        items={available} draftMedia={draftMedia} onUpload={uploadPhoto} optional
        multiple={multiple} uploadLabel={multiple ? "Загрузить фотографии" : undefined}
        onChange={(photo) => {
          if (photo) update((current) => current.includes(photo) ? current : [...current, photo]);
        }} />
    </>
  );
}

export function GuideFields({
  section, value, change, items, draftMedia, uploadPhoto, selectedItem,
}: SpareMedia & { section: SectionId; value: Guide; change: Dispatch<SetStateAction<Guide>>; selectedItem?: string }) {
  const banner = getGuideBanner(section);
  return (
    <>
      <section className="sa-panel">
        <h2>Страница</h2>
        {banner && <>
          <Field label="Заголовок баннера" value={value.banner?.heading ?? banner.heading}
            maxLength={guideBannerLimits.heading} hint="Пустое поле возвращает утверждённый заголовок баннера."
            onChange={(heading) => change((current) => ({ ...current, banner: { ...current.banner, heading } }))} />
          <Field label="Подзаголовок баннера" value={value.banner?.subtitle ?? banner.subtitle}
            maxLength={guideBannerLimits.subtitle} hint="Пустое поле возвращает утверждённый подзаголовок."
            onChange={(subtitle) => change((current) => ({ ...current, banner: { ...current.banner, subtitle } }))} />
        </>}
        <Field label="Заголовок страницы" value={value.heading}
          hint={banner ? "Используется в описании, Mini App и в структурированных данных сайта." : undefined}
          onChange={(heading) => change({ ...value, heading })} />
        <Field label={banner ? "Введение" : "Краткое описание"} multiline value={value.intro}
          onChange={(intro) => change({ ...value, intro })} />
        <Field label="Основной текст" multiline value={value.body}
          onChange={(body) => change({ ...value, body })} />
        {value.action === "enquire" && <AssistantKnowledgeField value={value.assistantKnowledge}
          onChange={(assistantKnowledge) => change({ ...value, assistantKnowledge })} />}
        <PhotosField label="Главная фотография" items={items} draftMedia={draftMedia}
          value={value.photo} onChange={(photo) => change((current) => ({ ...current, photo }))} onUpload={uploadPhoto} />
        <Field label="Подпись к главной фотографии" value={value.caption}
          onChange={(caption) => change({ ...value, caption })} />
        <Field label="Заголовок раздела" value={value.section}
          onChange={(section) => change({ ...value, section })} />
      </section>
      {value.items.length > 0 && (
        <section className="sa-panel" id="site-objects">
          <h2>Карточки объектов</h2>
          {value.items.map((item, index) => {
            type Item = Guide["items"][number];
            const hasObjectPage = Boolean(item.room) || isObjectGuideSection(section);
            const update = (patch: Partial<Item> | ((entry: Item) => Partial<Item>)) => change((current) => ({
              ...current,
              items: current.items.map((entry) =>
                entry.id === item.id ? { ...entry, ...(typeof patch === "function" ? patch(entry) : patch) } : entry),
            }));
            return (
              <details className="sa-item" key={item.id} open={selectedItem === item.id ? true : undefined}>
                <summary>{item.name} {!item.visible && <span className="sa-hint">· Снято с публикации</span>}</summary>
                <div className="sa-stack">
                  <Field label="Название объекта" value={item.name} onChange={(name) => update({ name })} />
                  <Field label="Характеристики" value={item.detail}
                    onChange={(detail) => update({ detail })} />
                  <Field label="Описание объекта" multiline value={item.description}
                    onChange={(description) => update({ description })} />
                  {hasObjectPage && <Field label="Подробное публичное описание" multiline maxLength={12000}
                    hint="Показывается на странице объекта. Если оставить поле пустым, будет использовано описание объекта выше."
                    value={item.publicDescription} onChange={(publicDescription) => update({ publicDescription })} />}
                  {(value.action === "stay" || value.action === "enquire") &&
                    <AssistantKnowledgeField value={item.assistantKnowledge}
                      onChange={(assistantKnowledge) => update({ assistantKnowledge })} />}
                  {item.room && <LodgingFields value={item.lodging} change={(lodging) => update({ lodging })} />}
                  {item.room && <fieldset className="sa-stack">
                    <legend>SEO страницы объекта</legend>
                    <Field label="SEO-заголовок" value={item.seo?.title} maxLength={140}
                      hint="По умолчанию используется название объекта."
                      onChange={(title) => update((entry) => ({ seo: { ...entry.seo, title } }))} />
                    <Field label="SEO-описание" value={item.seo?.description} maxLength={320} multiline
                      hint="По умолчанию используется начало публичного описания."
                      onChange={(description) => update((entry) => ({ seo: { ...entry.seo, description } }))} />
                    <label className="sa-check">
                      <input type="checkbox" checked={item.seo?.indexable !== false}
                        onChange={(event) => {
                          const indexable = event.target.checked;
                          update((entry) => ({ seo: { ...entry.seo, indexable } }));
                        }} />
                      Разрешить индексацию страницы объекта, если каталог индексируется
                    </label>
                  </fieldset>}
                  <PhotosField label="Фотография объекта" items={items} draftMedia={draftMedia}
                    value={item.photo} onChange={(photo) => update({ photo: photo || undefined })}
                    onUpload={hasObjectPage ? (file) => uploadPhoto(file) : uploadPhoto} optional />
                  {hasObjectPage && <fieldset className="sa-stack">
                    <legend>Фотогалерея объекта</legend>
                    <GalleryFields gallery={item.gallery ?? []} items={items} draftMedia={draftMedia} uploadPhoto={uploadPhoto}
                      update={(edit) => update((entry) => ({ gallery: edit(entry.gallery ?? []) }))} />
                  </fieldset>}
                  {item.room === "modular" && <p className="sa-hint">
                    Чтобы показать карточку гостям, добавьте описание и фотографию, отметьте «Показывать на странице» и опубликуйте раздел.
                  </p>}
                  {item.room === "dom-banya" && <p className="sa-hint">
                    Для публикации карточки заполните краткое описание, главное фото и максимальную вместимость, затем включите видимость.
                  </p>}
                  <div className="sa-item-head">
                    <label className="sa-check">
                      <input type="checkbox" checked={item.visible}
                        onChange={(event) => update({ visible: event.target.checked })} />
                      Показывать на странице
                    </label>
                    <MoveButtons name={item.name} index={index} count={value.items.length}
                      move={(step) => change({ ...value, items: moveAt(value.items, index, step) })} />
                  </div>
                </div>
              </details>
            );
          })}
        </section>
      )}
      {value.gallery && (
        <section className="sa-panel sa-stack">
          <h2>Изображения галереи</h2>
          <GalleryFields gallery={value.gallery} items={items} draftMedia={draftMedia} uploadPhoto={uploadPhoto}
            update={(edit) => change((current) => ({ ...current, gallery: edit(current.gallery ?? []) }))} />
        </section>
      )}
    </>
  );
}

export function BookFields({ value, change, items, draftMedia, uploadPhoto }: Change<Book> & SpareMedia) {
  return (
    <section className="sa-panel">
      <h2>Главы книги</h2>
      {value.chapters.map((chapter, index) => {
        const update = (updated: Book["chapters"][number]) => change({
          ...value,
          chapters: value.chapters.map((entry) => entry.id === chapter.id ? updated : entry),
        });
        return (
          <details className="sa-item" key={chapter.id} open={index === 0 ? true : undefined}>
            <summary>Глава {index + 1} · {chapter.title}</summary>
            <div className="sa-stack">
              <Field label="Название главы" value={chapter.title} onChange={(title) => update({ ...chapter, title })} />
              <Field label="Подпись в оглавлении" value={chapter.label} onChange={(label) => update({ ...chapter, label })} />
              {chapter.layout === "manifesto" ? (
                <ManifestoFields value={chapter} change={update} />
              ) : (
                <>
                  <Field label="Короткое описание" multiline value={chapter.text}
                    onChange={(text) => update({ ...chapter, text })} />
                  <PhotosField label="Фотография главы" value={chapter.photo ?? ""} items={items}
                    draftMedia={draftMedia} optional={chapter.layout === "events"}
                    onUpload={uploadPhoto}
                    onChange={(photo) => {
                      if (chapter.layout === "events") {
                        update({ ...chapter, photo: photo || undefined });
                        return;
                      }
                      update({ ...chapter, photo });
                    }} />
                  <Field label="Подпись к фотографии" value={chapter.caption ?? ""}
                    onChange={(caption) => update({ ...chapter, caption })} />
                  {chapter.layout === "index" && chapter.entries?.map((entry, index, entries) => (
                    <div className="sa-fields" key={index}>
                      <Field label={`Текст ссылки ${index + 1}`} value={entry.title}
                        onChange={(title) => update({
                          ...chapter,
                          entries: entries.map((item, i) => i === index ? { ...item, title } : item),
                        })} />
                      <label className="sa-field">
                        Раздел сайта
                        <select value={entry.section} onChange={(event) => update({
                          ...chapter,
                          entries: entries.map((item, i) => i === index
                            ? { ...item, section: event.target.value as SectionId }
                            : item),
                        })}>
                          {sectionIds.map((id) => <option key={id} value={id}>{sections[id]}</option>)}
                        </select>
                      </label>
                    </div>
                  ))}
                </>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}

function ManifestoFields({ value, change }: Change<ManifestoChapter>) {
  return (
    <>
      <Field label="Подзаголовок" multiline value={value.subtitle}
        onChange={(subtitle) => change({ ...value, subtitle })} />
      {value.paragraphs.map((paragraph, index) => (
        <Fragment key={index}>
          <Field label={`Абзац ${index + 1}`} multiline value={paragraph}
            onChange={(next) => change({
              ...value,
              paragraphs: value.paragraphs.map((item, i) => i === index ? next : item),
            })} />
          {index === 2 && (
            <Field label="Ключевая фраза" value={value.emphasis}
              onChange={(emphasis) => change({ ...value, emphasis })} />
          )}
        </Fragment>
      ))}
      <Field label="Заключительная фраза" value={value.closing}
        onChange={(closing) => change({ ...value, closing })} />
      <Field label="Цитата под гравюрой" multiline value={value.quote}
        onChange={(quote) => change({ ...value, quote })} />
    </>
  );
}

export function ContactFields({ value, change }: Change<Contacts>) {
  const info = value.guestInformation ?? {};
  function updateInfo(patch: NonNullable<Contacts["guestInformation"]>) {
    change({ ...value, guestInformation: { ...info, ...patch } });
  }
  return (
    <>
      <section className="sa-panel">
        <h2>Как связаться</h2>
        <div className="sa-fields">
          <Field label="Телефон" value={value.phone} type="tel"
            onChange={(phone) => change({ ...value, phone })} />
          <Field label="Электронная почта" value={value.email} type="email"
            onChange={(email) => change({ ...value, email })} />
        </div>
        <Field label="Адрес" value={value.address} onChange={(address) => change({ ...value, address })} />
        <Field label="Населённый пункт" value={value.location}
          onChange={(location) => change({ ...value, location })} />
        <div className="sa-fields">
          <Field label="Широта" value={Number.isFinite(value.latitude) ? value.latitude : ""} type="number"
            onChange={(latitude) => change({ ...value, latitude: latitude === "" ? NaN : Number(latitude) })} />
          <Field label="Долгота" value={Number.isFinite(value.longitude) ? value.longitude : ""} type="number"
            onChange={(longitude) => change({ ...value, longitude: longitude === "" ? NaN : Number(longitude) })} />
        </div>
      </section>
      <section className="sa-panel">
        <h2>Справочная информация для гостей</h2>
        <Field label="Описание комплекса" value={info.description} multiline onChange={(description) => updateInfo({ description })} />
        <AssistantKnowledgeField value={info.assistantKnowledge} onChange={(assistantKnowledge) => updateInfo({ assistantKnowledge })} />
        <Field label="Правила посещения" value={info.visitingTerms} multiline onChange={(visitingTerms) => updateInfo({ visitingTerms })} />
        <Field label="Правила проживания" value={info.stayRules} multiline onChange={(stayRules) => updateInfo({ stayRules })} />
        <div className="sa-fields">
          <label className="sa-field">Время заезда
            <input type="time" value={info.checkIn ?? ""} onChange={(event) => updateInfo({ checkIn: event.target.value })} />
          </label>
          <label className="sa-field">Время выезда
            <input type="time" value={info.checkOut ?? ""} onChange={(event) => updateInfo({ checkOut: event.target.value })} />
          </label>
        </div>
        <Field label="Информация о ресторане" value={info.restaurant} multiline onChange={(restaurant) => updateInfo({ restaurant })} />
        {(info.restaurant?.trim() || info.restaurantAssistantKnowledge) &&
          <AssistantKnowledgeField value={info.restaurantAssistantKnowledge}
            onChange={(restaurantAssistantKnowledge) => updateInfo({ restaurantAssistantKnowledge })} />}
        <h3>Частые вопросы</h3>
        {info.faq?.map((entry, index, faq) => (
          <div className="sa-item sa-stack" key={index}>
            <Field label="Вопрос" value={entry.question} onChange={(question) => updateInfo({
              faq: faq.map((row, position) => position === index ? { ...row, question } : row),
            })} />
            <Field label="Ответ" value={entry.answer} multiline onChange={(answer) => updateInfo({
              faq: faq.map((row, position) => position === index ? { ...row, answer } : row),
            })} />
            <div><button type="button" className="sa-button"
              onClick={() => updateInfo({ faq: faq.filter((_, position) => position !== index) })}>Убрать вопрос</button></div>
          </div>
        ))}
        <div><button type="button" className="sa-button" disabled={(info.faq?.length ?? 0) >= 40}
          onClick={() => updateInfo({ faq: [...(info.faq ?? []), { question: "", answer: "" }] })}>Добавить вопрос</button></div>
      </section>
      <section className="sa-panel">
        <h2>Социальные сети</h2>
        {value.socials.map((link, index) => (
          <div className="sa-item sa-stack" key={index}>
            <Field label="Название" value={link.name} onChange={(name) => change({
              ...value, socials: value.socials.map((item, i) => i === index ? { ...item, name } : item),
            })} />
            <Field label="Официальная ссылка" value={link.url} type="url" onChange={(url) => change({
              ...value, socials: value.socials.map((item, i) => i === index ? { ...item, url } : item),
            })} />
            <div className="sa-actions">
              <button type="button" className="sa-button"
                onClick={() => change({ ...value, socials: value.socials.filter((_, i) => i !== index) })}>
                Убрать ссылку
              </button>
            </div>
          </div>
        ))}
        <div className="sa-actions">
          <button type="button" className="sa-button"
            onClick={() => change({ ...value, socials: [...value.socials, { name: "", url: "" }] })}>
            Добавить ссылку
          </button>
        </div>
      </section>
    </>
  );
}
