"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { miniAppCardHref, rublevkaTelegramBotUrl } from "@/content/miniapp";
import type { miniAppTelegramHistory } from "@/server/assistant/telegram-store";
import type { MiniAppDeliveryStatus } from "@/server/assistant/miniapp-receipts";
import { ChatError, chatRequest, type MiniAppSession } from "./assistant-client";
import { useMiniAppLaunch } from "./telegram-shell";

type Dialog = Awaited<ReturnType<typeof miniAppTelegramHistory>>;
type Send = { id: string; status: MiniAppDeliveryStatus; contact?: "ready" | "invalid" };
type Message = { id: string; dialogId: string | null; text: string; context: { path: string } };

const deliveryText: Record<MiniAppDeliveryStatus, string> = {
  queued: "Сохранено. Ожидает отправки.",
  sending: "Передаём сообщение…",
  retrying: "Связь временно недоступна. Повторим отправку.",
  uncertain: "Приём пока не подтверждён. Проверяем повторно.",
  accepted: "Принято в обработку.",
  failed: "Передать сообщение не удалось.",
  unconfirmed: "Приём сообщения не подтверждён. Проверьте ответ в чате с ботом.",
  cancelled: "Передача остановлена из-за изменения диалога.",
};

const errors: Record<string, string> = {
  reply_pending: "Дождитесь ответа на предыдущее сообщение.",
  contact_notice_pending: "Сначала дождитесь уведомления о добровольной передаче номера в личном чате с ботом.",
  dialog_changed: "Диалог изменился. Проверьте обновлённую переписку и отправьте сообщение снова.",
  dialog_closed: "Диалог завершён. Начать новый можно в личном чате с ботом.",
  rate_limited: "Слишком много запросов. Попробуйте через минуту.",
};

function Conversation({ proof, session, contextPath }: { proof: string; session: MiniAppSession; contextPath: string }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [blocked, setBlocked] = useState("");
  const [readError, setReadError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [submitted, setSubmitted] = useState<Send | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const last = useRef<HTMLDivElement>(null);
  const send = useRef<Message | null>(null);
  const inFlight = useRef(false);
  const latest = dialog?.messages.at(-1)?.id;
  const queued = submitted && !submitted.contact && !dialog?.messages.some(({ id }) => id === submitted.id) ? submitted : null;
  const contact = submitted?.contact ? { contact: submitted.contact, status: submitted.status } : dialog?.contactDelivery;

  useEffect(() => {
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const snapshot = await chatRequest<Dialog>("messages", proof, undefined, lifetime.signal);
        if (lifetime.signal.aborted) return;
        setDialog(snapshot);
        setSubmitted(null);
        setReadError("");
      } catch (error) {
        if (lifetime.signal.aborted) return;
        if (error instanceof ChatError && (error.status === 401 || error.status === 403 || error.code === "channel_unavailable")) {
          setDialog(null);
          setBlocked(error.status === 401 ? "Откройте Mini App заново из Telegram." : "Ассистент временно недоступен.");
          return;
        }
        setReadError("Не удалось обновить переписку. Повторяем подключение.");
      }
      timer = setTimeout(poll, 4000);
    }

    void poll();
    return () => { lifetime.abort(); clearTimeout(timer); };
  }, [proof]);

  useEffect(() => {
    if (latest) last.current?.scrollIntoView({ block: "nearest" });
  }, [latest]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || dialog.closed || blocked || !draft.trim() || inFlight.current) return;
    if (!send.current) send.current = { id: crypto.randomUUID(), text: draft.trim(), dialogId: dialog.dialogId, context: { path: contextPath } };
    inFlight.current = true;
    setSending(true);
    setFeedback("");
    try {
      const result = await chatRequest<Send>("messages", proof, send.current);
      setDraft("");
      send.current = null;
      setSubmitted(result);
    } catch (error) {
      if (error instanceof ChatError && (error.status === 401 || error.status === 403)) {
        send.current = null;
        setDraft("");
        setDialog(null);
        setBlocked("Откройте Mini App заново из Telegram.");
      } else {
        if (error instanceof ChatError && error.status < 500 && error.status !== 429) send.current = null;
        setFeedback(error instanceof ChatError && errors[error.code] || "Не удалось подтвердить отправку. Попробуйте ещё раз.");
      }
    } finally { inFlight.current = false; setSending(false); }
  }

  return (
    <>
      {blocked && <p role="status">{blocked}</p>}
      {!blocked && !dialog && <p role="status">{readError || "Загружаем переписку…"}</p>}
      {dialog && (
        <>
          <div className="mini-transcript" role="log" aria-label="Переписка">
            {!dialog.messages.length && <p>{session?.greeting}</p>}
            {dialog.messages.map((message) => (
              <article key={message.id} data-source={message.source}>
                <strong>{message.source === "guest" ? "Вы" : message.source === "staff" ? "Администратор" : "Ассистент"}</strong>
                <p>{message.text}</p>
                {message.cards.map(({ title, url }) => {
                  const internal = miniAppCardHref(url, location.origin);
                  if (internal) return <Link key={url} href={internal} scroll={false}>{title}</Link>;
                  if (/^tel:\+?[\d-]+$/i.test(url)) return <a key={url} href={url}>{title}</a>;
                  try {
                    const target = new URL(url, location.origin);
                    if (target.origin !== location.origin && target.protocol === "https:") {
                      return <a key={url} href={target.href} target="_blank" rel="noopener noreferrer">{title}</a>;
                    }
                  } catch { /* An invalid URL is displayed as text. */ }
                  return <span key={url}>{title}</span>;
                })}
                {message.delivery && <small>{deliveryText[message.delivery]}</small>}
                {message.source === "guest" && message.status === "failed" &&
                  (!message.delivery || message.delivery === "accepted") && <small>Ответ пока недоступен.</small>}
              </article>
            ))}
            <div ref={last} />
          </div>
          {dialog.owner === "staff" && <p role="status">К переписке подключился администратор.</p>}
          {queued && <p role="status">{deliveryText[queued.status]}</p>}
          {contact && <p role="status">
            {contact.contact === "ready" ? "Номер сохранён для этой заявки." : "Проверьте формат номера или продолжите без телефона."}
            {" "}{deliveryText[contact.status]}
          </p>}
          {dialog.closed ? <p role="status">{errors.dialog_closed}</p> : (
            <form className="mini-compose" onSubmit={submit}>
              <label htmlFor="mini-message">Сообщение</label>
              <textarea id="mini-message" maxLength={2000} rows={2} value={draft} disabled={sending}
                onChange={(event) => { setDraft(event.target.value); send.current = null; }} />
              <button className="mini-primary" disabled={sending || !draft.trim()}>Отправить</button>
            </form>
          )}
          {(feedback || readError) && <p role="status">{feedback || readError}</p>}
        </>
      )}
      <a className="mini-bot-link" href={rublevkaTelegramBotUrl}>Открыть чат в Telegram</a>
    </>
  );
}

export function MiniAppAssistant() {
  const { status, proof, session, contextPath } = useMiniAppLaunch();
  return (
    <main className="mini-content mini-assistant">
      <h1>Ассистент</h1>
      {session && proof ? <Conversation key={proof} proof={proof} session={session} contextPath={contextPath} /> : (
        <>
          <p role="status">{status}</p>
          <a className="mini-bot-link" href={rublevkaTelegramBotUrl}>Открыть чат в Telegram</a>
        </>
      )}
    </main>
  );
}
