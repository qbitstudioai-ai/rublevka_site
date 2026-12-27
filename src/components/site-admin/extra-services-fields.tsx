import { useState, type ComponentProps } from "react";
import type { ExtraService, ExtraServicesCategory, ExtraServicesDocument } from "@/server/cms/extra-services";
import { AssistantKnowledgeField, GalleryFields } from "./content-fields";
import { Field, MoveButtons, moveAt } from "./fields";
import { PhotosField } from "./photo-field";

type Media = Pick<ComponentProps<typeof PhotosField>, "items" | "draftMedia"> & {
  uploadPhoto: ComponentProps<typeof PhotosField>["onUpload"];
};

function ServiceFields({
  service, change, uploadPhoto, ...media
}: Media & {
  service: ExtraService;
  change: (edit: (service: ExtraService) => ExtraService) => void;
}) {
  const set = (patch: Partial<ExtraService>) => change((current) => ({ ...current, ...patch }));
  return (
    <>
      <Field label="Название услуги" value={service.name} maxLength={120} onChange={(name) => set({ name })} />
      <Field label="Полное описание" value={service.description} maxLength={8000} multiline
        onChange={(description) => set({ description })} />
      <AssistantKnowledgeField value={service.assistantKnowledge}
        onChange={(assistantKnowledge) => set({ assistantKnowledge })} />
      <Field label="Стоимость, ₽" value={service.price} maxLength={12}
        hint="Например, 2500 или 2500,50. Поле обязательно для публикации."
        onChange={(price) => set({ price })} />
      <Field label="Комментарий к стоимости" value={service.priceNote} maxLength={160}
        hint="Например, «за одного человека», «от 10 чел.» или «за сутки»."
        onChange={(priceNote) => set({ priceNote })} />
      <h4>Фотографии услуги</h4>
      <p className="sa-hint">Первая фотография будет обложкой. Порядок можно изменить стрелками.</p>
      <GalleryFields gallery={service.gallery} {...media} uploadPhoto={uploadPhoto} multiple
        update={(edit) => change((current) => ({ ...current, gallery: edit(current.gallery) }))} />
      <label><input type="checkbox" checked={service.visible}
        onChange={(event) => set({ visible: event.target.checked })} /> Показывать услугу</label>
    </>
  );
}

export function ExtraServicesFields({
  value, change, uploadPhoto, ...media
}: Media & {
  value: ExtraServicesDocument;
  change: (edit: (value: ExtraServicesDocument) => ExtraServicesDocument) => void;
}) {
  const [opened, setOpened] = useState<string>();
  const [openedService, setOpenedService] = useState<string>();
  const editCategories = (edit: (categories: ExtraServicesCategory[]) => ExtraServicesCategory[]) =>
    change((current) => ({ ...current, categories: edit(current.categories) }));
  const editCategory = (id: string, edit: (category: ExtraServicesCategory) => ExtraServicesCategory) =>
    editCategories((categories) => categories.map((category) => category.id === id ? edit(category) : category));

  return (
    <>
      <section className="sa-panel sa-stack">
        <h2>Баннер страницы</h2>
        <PhotosField label="Фотография баннера" value={value.photo} {...media} optional onUpload={uploadPhoto}
          onChange={(photo) => change((current) => ({ ...current, photo }))} />
        <AssistantKnowledgeField value={value.assistantKnowledge}
          onChange={(assistantKnowledge) => change((current) => ({ ...current, assistantKnowledge }))} />
      </section>
      <section className="sa-panel sa-stack">
        <h2>Тематики услуг</h2>
        <p className="sa-hint">Тематика появится на сайте, когда в ней будет хотя бы одна видимая услуга.</p>
        <div><button className="sa-button" type="button" onClick={() => {
          const id = crypto.randomUUID();
          editCategories((categories) => [...categories, { id, name: "", photo: "", visible: true, services: [] }]);
          setOpened(id);
        }}>Добавить тематику</button></div>
        {value.categories.map((category, index) => {
          const name = category.name || "Новая тематика";
          const set = (patch: Partial<ExtraServicesCategory>) => editCategory(category.id,
            (current) => ({ ...current, ...patch }));
          const editServices = (edit: (services: ExtraService[]) => ExtraService[]) => editCategory(category.id,
            (current) => ({ ...current, services: edit(current.services) }));
          return (
            <details className="sa-panel" key={category.id} open={opened === category.id}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open;
                setOpened((current) => isOpen ? category.id : current === category.id ? undefined : current);
              }}>
              <summary>{name} · {category.services.length}{!category.visible && " · Скрыта"}</summary>
              <div className="sa-stack">
                <Field label="Название тематики" value={category.name} maxLength={120} onChange={(name) => set({ name })} />
                <PhotosField label="Обложка тематики" value={category.photo} {...media} optional
                  onUpload={uploadPhoto} onChange={(photo) => set({ photo })} />
                <label><input type="checkbox" checked={category.visible}
                  onChange={(event) => set({ visible: event.target.checked })} /> Показывать тематику</label>
                <MoveButtons name={name} index={index} count={value.categories.length}
                  move={(step) => editCategories((categories) => moveAt(categories, index, step))} />
                <h3>Услуги тематики</h3>
                <div><button className="sa-button" type="button" onClick={() => {
                  const id = crypto.randomUUID();
                  editServices((services) => [...services, {
                    id, name: "", description: "", price: "", priceNote: "", visible: true, gallery: [],
                  }]);
                  setOpenedService(id);
                }}>Добавить услугу</button></div>
                {category.services.map((service, position) => {
                  const serviceName = service.name || "Новая услуга";
                  return (
                    <details className="sa-panel" key={service.id} open={openedService === service.id}
                      onToggle={(event) => {
                        const isOpen = event.currentTarget.open;
                        setOpenedService((current) => isOpen ? service.id : current === service.id ? undefined : current);
                      }}>
                      <summary>{serviceName}{!service.visible && " · Скрыта"}</summary>
                      <div className="sa-stack">
                        <ServiceFields service={service} {...media} uploadPhoto={uploadPhoto}
                          change={(edit) => editServices((services) => services.map((item) =>
                            item.id === service.id ? edit(item) : item))} />
                        <MoveButtons name={serviceName} index={position} count={category.services.length}
                          move={(step) => editServices((services) => moveAt(services, position, step))} />
                        <div><button className="sa-button" type="button" onClick={() => {
                          if (window.confirm(`Удалить услугу «${serviceName}» из черновика?`)) {
                            editServices((services) => services.filter(({ id }) => id !== service.id));
                          }
                        }}>Удалить услугу</button></div>
                      </div>
                    </details>
                  );
                })}
                <div><button className="sa-button" type="button" onClick={() => {
                  if (window.confirm(`Удалить тематику «${name}» и все её услуги из черновика?`)) {
                    editCategories((categories) => categories.filter(({ id }) => id !== category.id));
                  }
                }}>Удалить тематику</button></div>
              </div>
            </details>
          );
        })}
      </section>
    </>
  );
}
