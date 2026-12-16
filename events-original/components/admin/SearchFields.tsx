"use client";

import { useActionState, useId, useState } from "react";
import { saveAgendaSearchAction, type ActionState } from "@/app/admin/actions";
import { searchMetadata, type SearchOverrides } from "@/lib/shared/search-metadata";
import { FieldError, FormMessage, submitWithoutReset, SubmitButton } from "./FormParts";

type Props = {
  initial?: SearchOverrides;
  fallback: { title: string; description?: string };
  canonical: string;
  errors?: Record<string, string>;
};

export function SearchFields({ initial, fallback, canonical, errors = {} }: Props) {
  const id = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const snippet = searchMetadata({ title, description }, fallback);
  return <section className="a-form-section" id="events-search" aria-labelledby={id}>
    <h2 id={id}>Поисковая выдача</h2>
    <label className="a-field">
      <span className="a-label">SEO-заголовок</span>
      <input name="seoTitle" value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
      <small className="a-hint">{[...title].length} симв. Рекомендуется около 50–60.</small>
      <FieldError id={id + "-title-error"} message={errors.seoTitle} />
    </label>
    <label className="a-field">
      <span className="a-label">SEO-описание</span>
      <textarea name="seoDescription" value={description} maxLength={320} onChange={(event) => setDescription(event.target.value)} />
      <small className="a-hint">{[...description].length} симв. Рекомендуется до 160.</small>
      <FieldError id={id + "-description-error"} message={errors.seoDescription} />
    </label>
    <input type="hidden" name="seoFields" value="1" />
    <label className="a-label">
      <input type="checkbox" name="seoIndexable" defaultChecked={initial?.indexable ?? true} />
      {" "}Разрешить индексацию после официального запуска
    </label>
    <p className="a-hint">Глобальный запрет на staging действует при любом выборе. Пустые поля используют название и описание страницы.</p>
    <div aria-label="Примерный поисковый сниппет">
      <p className="a-hint">Поисковая система может сформировать другой сниппет.</p>
      <p className="a-url">{canonical}</p>
      <p><strong>{snippet.title}</strong></p>
      <p>{snippet.description}</p>
    </div>
  </section>;
}

export function AgendaSearchForm(props: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveAgendaSearchAction, {});
  return <form className="a-form" onSubmit={(event) => submitWithoutReset(event, action)}>
    <SearchFields {...props} errors={state.errors} />
    <FormMessage state={state} />
    <SubmitButton pending={pending} pendingText="Сохраняем…">Сохранить SEO афиши</SubmitButton>
  </form>;
}
