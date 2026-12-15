import { useId, useState, type ComponentProps } from "react";
import { partnerLimits as limits, type Partner, type PartnersDocument } from "@/server/cms/partners";
import { GalleryFields } from "./content-fields";
import { Field, MoveButtons, moveAt } from "./fields";
import { PhotosField } from "./photo-field";

type Media = Pick<ComponentProps<typeof PhotosField>, "items" | "draftMedia"> & {
  uploadPhoto: ComponentProps<typeof PhotosField>["onUpload"];
};

export function PartnersFields({
  value, change, items, draftMedia, uploadPhoto,
}: Media & {
  value: PartnersDocument;
  change: (update: (value: PartnersDocument) => PartnersDocument) => void;
}) {
  const [editingPartner, setEditingPartner] = useState<string>();
  const [openDirection, setOpenDirection] = useState<string>();
  const galleryHeadingId = useId();
  const { directions } = value;
  const saveDirections = (next: PartnersDocument["directions"]) => change((current) => ({ ...current, directions: next }));
  const updateDirection = (id: string, patch: Partial<PartnersDocument["directions"][number]>) =>
    change((current) => ({
      ...current,
      directions: current.directions.map((direction) => direction.id === id ? { ...direction, ...patch } : direction),
    }));

  function addDirection() {
    const id = crypto.randomUUID();
    setOpenDirection(id);
    saveDirections([...directions, {
      id, name: "", description: "", photo: value.photo, visible: true, partners: [],
    }]);
  }

  function movePartner(from: string, to: string, partner: Partner) {
    change((current) => {
      const moving = current.directions.find(({ id }) => id === from)?.partners.find(({ id }) => id === partner.id);
      if (!moving) return current;
      return {
        ...current,
        directions: current.directions.map((direction) => {
          if (direction.id === from) {
            return { ...direction, partners: direction.partners.filter(({ id }) => id !== partner.id) };
          }
          if (direction.id === to) return { ...direction, partners: [...direction.partners, moving] };
          return direction;
        }),
      };
    });
    setOpenDirection(to);
  }

  function updatePartner(id: string, edit: (partner: Partner) => Partner) {
    change((current) => ({
      ...current,
      directions: current.directions.map((direction) => direction.partners.some((partner) => partner.id === id)
        ? { ...direction, partners: direction.partners.map((partner) => partner.id === id ? edit(partner) : partner) }
        : direction),
    }));
  }

  return (
    <>
      <section className="sa-panel sa-stack">
        <h2>Страница партнёров</h2>
        <Field label="Заголовок баннера" value={value.heading} maxLength={limits.heading}
          onChange={(heading) => change((current) => ({ ...current, heading }))} />
        <Field label="Подзаголовок баннера" value={value.subtitle} maxLength={limits.subtitle}
          onChange={(subtitle) => change((current) => ({ ...current, subtitle }))} />
        <PhotosField label="Изображение баннера" value={value.photo} items={items}
          draftMedia={draftMedia} onUpload={uploadPhoto} onChange={(photo) => change((current) => ({ ...current, photo }))} />
        <Field label="Вступительное описание" value={value.intro} maxLength={limits.intro}
          onChange={(intro) => change((current) => ({ ...current, intro }))} multiline />
      </section>
      <section className="sa-panel sa-stack">
        <h2>Направления деятельности</h2>
        <div><button className="sa-button" type="button" onClick={addDirection}>Добавить направление</button></div>
        {directions.map((direction, index) => (
          <details className="sa-panel" key={direction.id} open={openDirection === direction.id}
            onToggle={(event) => {
              const isOpen = event.currentTarget.open;
              setOpenDirection((current) => isOpen ? direction.id : current === direction.id ? undefined : current);
            }}>
            <summary>{direction.name || "Новое направление"} · {direction.partners.length}
              {!direction.visible && " · Скрыто"}</summary>
            <div className="sa-stack">
              <Field label="Название направления" value={direction.name} maxLength={limits.directionName}
                onChange={(name) => updateDirection(direction.id, { name })} />
              <Field label="Описание направления" value={direction.description} multiline
                maxLength={limits.directionDescription}
                onChange={(description) => updateDirection(direction.id, { description })} />
              <label><input type="checkbox" checked={direction.visible}
                onChange={(event) => updateDirection(direction.id, { visible: event.target.checked })} /> Показывать направление</label>
              <MoveButtons name={direction.name || "Новое направление"} index={index} count={directions.length}
                move={(step) => saveDirections(moveAt(directions, index, step))} />

              <h3>Партнёры направления</h3>
              <div><button className="sa-button" type="button" onClick={() => {
                const id = crypto.randomUUID();
                setEditingPartner(id);
                updateDirection(direction.id, {
                  partners: [...direction.partners, {
                    id, name: "", phone: "", contact: "", website: "", description: "", visible: true,
                  }],
                });
              }}>Добавить партнёра</button></div>
              {direction.partners.map((partner, position) => {
                const name = partner.name || "Новый партнёр";
                const update = (patch: Partial<Partner>) => updatePartner(partner.id, (current) => ({ ...current, ...patch }));
                const headingId = `${galleryHeadingId}-${partner.id}`;
                return (
                  <details className="sa-panel" key={partner.id} open={editingPartner === partner.id}
                    onToggle={(event) => {
                      const isOpen = event.currentTarget.open;
                      setEditingPartner((current) => isOpen ? partner.id : current === partner.id ? undefined : current);
                    }}>
                    <summary>{name}{!partner.visible && " · Скрыт"}</summary>
                    <div className="sa-stack">
                      <Field label="Наименование" value={partner.name} maxLength={limits.name}
                        onChange={(name) => update({ name })} />
                      <Field label="Телефон" type="tel" value={partner.phone} maxLength={limits.phone}
                        onChange={(phone) => update({ phone })} />
                      <Field label="Контакт" value={partner.contact} maxLength={limits.contact}
                        onChange={(contact) => update({ contact })} />
                      <Field label="Адрес сайта" type="url" value={partner.website} maxLength={limits.website}
                        onChange={(website) => update({ website })} />
                      <Field label="Краткая информация о партнёре" value={partner.description} multiline
                        maxLength={limits.description} onChange={(description) => update({ description })} />
                      <section className="sa-stack" aria-labelledby={headingId}>
                        <h4 id={headingId}>Фотографии партнёра</h4>
                        <p className="sa-hint">Первая фотография — основная. Порядок можно изменить стрелками.</p>
                        <GalleryFields gallery={partner.gallery ?? []} items={items}
                          draftMedia={draftMedia} uploadPhoto={uploadPhoto} multiple
                          update={(edit) => updatePartner(partner.id, (current) => {
                            const gallery = edit(current.gallery ?? []);
                            return { ...current, gallery: gallery.length ? gallery : undefined };
                          })} />
                      </section>
                      <label><input type="checkbox" checked={partner.visible}
                        onChange={(event) => update({ visible: event.target.checked })} /> Показывать партнёра</label>
                      <label className="sa-field">Направление
                        <select value={direction.id} onChange={(event) => movePartner(direction.id, event.target.value, partner)}>
                          {directions.map((target) => <option key={target.id} value={target.id}>{target.name || "Новое направление"}</option>)}
                        </select>
                      </label>
                      <div className="sa-actions">
                        <MoveButtons index={position} count={direction.partners.length} name={name}
                          move={(step) => updateDirection(direction.id, { partners: moveAt(direction.partners, position, step) })} />
                        <button className="sa-button" type="button" onClick={() => {
                          if (window.confirm(`Удалить запись «${name}» из черновика?`)) {
                            updateDirection(direction.id, { partners: direction.partners.filter(({ id }) => id !== partner.id) });
                          }
                        }}>Удалить партнёра</button>
                      </div>
                    </div>
                  </details>
                );
              })}
              {direction.partners.length > 0 && <p className="sa-hint">
                Чтобы удалить направление, перенесите партнёров или удалите их и сохраните черновик. Также можно скрыть направление.
              </p>}
              <div><button className="sa-button" type="button" disabled={direction.partners.length > 0}
                onClick={() => {
                  if (window.confirm(`Удалить направление «${direction.name || "Новое направление"}» из черновика?`)) {
                    saveDirections(directions.filter(({ id }) => id !== direction.id));
                  }
                }}>Удалить направление</button></div>
            </div>
          </details>
        ))}
      </section>
    </>
  );
}
