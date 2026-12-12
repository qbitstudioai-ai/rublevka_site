"use client";

import Image from "next/image";
import { useActionState, useEffect, useRef, useState } from "react";
import { updateSeason, type SeasonEditorState } from "@/app/admin/site/season/actions";
import type { Season } from "../../../events-original/lib/shared/season";
import { Status } from "./fields";

const seasonNames: Record<Season, string> = {
  spring: "Весна", summer: "Лето", autumn: "Осень", winter: "Зима",
};
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long", timeZone: "Europe/Volgograd",
});
const instantFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Volgograd",
});

type SeasonEditorProps = {
  initial: SeasonEditorState["record"];
  calendar: { current: Season; next: { season: Season; date: string } };
  covers: { season: Season; src: string }[];
  canPublish: boolean;
};

export function SeasonEditor({ initial, ...props }: SeasonEditorProps) {
  const [state, action, pending] = useActionState(updateSeason, { record: initial });
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.message) notice.current?.focus();
  }, [state.message, state.record.revision]);
  return (
    <div className="sa-stack">
      {state.message && <p ref={notice} tabIndex={-1} role="status">{state.message}</p>}
      <SeasonForm key={state.record.revision} {...props} state={state} action={action} pending={pending} />
    </div>
  );
}

function SeasonForm({
  state, action, pending, calendar, covers, canPublish,
}: Omit<SeasonEditorProps, "initial"> & {
  state: SeasonEditorState; action: (form: FormData) => void; pending: boolean;
}) {
  const { record } = state;
  const published = record.published.mode === "manual" ? record.published.season : calendar.current;
  const [mode, setMode] = useState(record.draft.mode);
  const [chosen, setChosen] = useState(record.draft.mode === "manual" ? record.draft.season : published);
  const dirty = mode !== record.draft.mode || (record.draft.mode === "manual" && chosen !== record.draft.season);
  const next = dateFormat.format(new Date(calendar.next.date + "T12:00:00Z"));
  return (
    <div className="sa-stack">
      <section className="sa-panel" aria-labelledby="season-publication">
        <h2 id="season-publication">Текущее оформление</h2>
        <dl className="sa-season-summary">
          <div><dt>Опубликованный сезон</dt><dd>{seasonNames[published]}</dd></div>
          <div><dt>Опубликованный режим</dt><dd>{record.published.mode === "auto" ? "Автоматический" : "Ручной"}</dd></div>
          <div><dt>Последняя публикация</dt><dd><time dateTime={record.publishedAt.toISOString()}>{instantFormat.format(record.publishedAt)}</time></dd></div>
        </dl>
        {record.published.mode === "auto" && (
          <p className="sa-hint">Следующее переключение — <time dateTime={calendar.next.date}>{next}</time> · новый сезон — {seasonNames[calendar.next.season].toLowerCase()}.</p>
        )}
        {!canPublish && <p role="status">CMS отключена. На публичном сайте действует конфигурация окружения.</p>}
      </section>
      <form action={action} className="sa-panel">
        <div className="sa-item-head"><h2>Настройка оформления</h2><Status state={record.state} /></div>
        {state.error && <p role="alert">{state.error}</p>}
        <input type="hidden" name="revision" value={record.revision} />
        <fieldset className="sa-season-fields" disabled={pending}>
          <legend>Режим управления</legend>
          <div className="sa-actions">
            <label className="sa-check"><input type="radio" name="mode" value="auto" checked={mode === "auto"} onChange={() => setMode("auto")} /> Автоматический</label>
            <label className="sa-check"><input type="radio" name="mode" value="manual" checked={mode === "manual"} onChange={() => setMode("manual")} /> Ручной</label>
          </div>
        </fieldset>
        {mode === "auto" && record.published.mode !== "auto" && (
          <p className="sa-hint">Сейчас по календарю — {seasonNames[calendar.current].toLowerCase()}. Следующее переключение — <time dateTime={calendar.next.date}>{next}</time></p>
        )}
        <fieldset className="sa-season-fields" disabled={mode === "auto" || pending}>
          <legend>Сезон оформления</legend>
          <div className="sa-season-grid">
            {covers.map(({ season, src }) => (
              <label key={season} className="sa-season-card">
                <Image src={src} alt="" width={1140} height={750} sizes="(max-width: 760px) 45vw, 19vw" />
                <span className="sa-check">
                  <input type="radio" name="season" value={season} checked={mode === "manual" && chosen === season} onChange={() => setChosen(season)} />
                  <strong>{seasonNames[season]}</strong>
                </span>
                {season === published && <span className="sa-status" data-state="published">Опубликован</span>}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="sa-actions">
          <button className="sa-button" name="command" value="save" disabled={pending || !dirty}>Сохранить черновик</button>
          <button className="sa-button sa-button-primary" name="command" value="publish" disabled={pending || dirty || !canPublish || record.state === "published"}>Опубликовать оформление</button>
          {record.hasPrevious && <button className="sa-button" name="command" value="restore" disabled={pending || !canPublish}>Восстановить предыдущую настройку</button>}
        </div>
      </form>
    </div>
  );
}
