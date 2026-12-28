"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import styles from "./GuestAssistant.module.css";
import { useAssistantChat } from "./useAssistantChat";

type Conversation = { open?: boolean; started?: boolean; size: number; draft: string };
const initial: Conversation = { size: 1, draft: "" };
const storageKey = "rublevka.guest-assistant.v2";

function restore(): Conversation {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (value && typeof value.open === "boolean" && [0, 1, 2].includes(value.size)) {
      return { ...initial, open: value.open, started: value.started === true, size: value.size };
    }
  } catch { /* Storage can be unavailable in private browsing. */ }
  return initial;
}

export function GuestAssistant({ connected = true, defaultOpen = true, renderLauncher }: {
  connected?: boolean;
  defaultOpen?: boolean;
  renderLauncher?: (openChat: () => void, restoreFocus: boolean) => ReactNode;
}) {
  const customLauncher = Boolean(renderLauncher);
  const [chat, setChat] = useState<Conversation | null>(null);
  const view = chat ?? initial;
  const open = renderLauncher ? view.open === true : chat !== null && (view.open ?? defaultOpen);
  const transport = useAssistantChat(connected && open && view.started === true);
  const messages = transport.dialog?.messages;
  const lastMessageId = messages?.at(-1)?.id;
  const history = useRef<HTMLDivElement>(null);
  const current = useRef(initial);
  const photo = useRef<HTMLDialogElement>(null);
  const widget = useRef<HTMLElement>(null);
  const minimize = useRef<HTMLButtonElement>(null);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  function openPhoto() {
    setPhotoLoaded(true);
    photo.current?.showModal();
  }
  const portraitButton = (
    <button type="button" className={open ? styles.portrait : styles.launcher}
      aria-label="Открыть фотографию ассистента" aria-haspopup="dialog" disabled={!chat} onClick={openPhoto} />
  );
  useEffect(() => {
    const restored = restore();
    current.current = customLauncher ? { ...restored, open: undefined } : restored;
    setChat(current.current);
  }, [customLauncher]);
  useEffect(() => {
    if (customLauncher && open) minimize.current?.focus();
  }, [customLauncher, open]);
  useEffect(() => {
    const viewport = window.visualViewport;
    function resize() {
      const height = viewport?.height ?? window.innerHeight;
      const bottom = Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0));
      widget.current?.style.setProperty("--visible-height", `${height}px`);
      widget.current?.style.setProperty("--keyboard-bottom", `${bottom}px`);
    }
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    const element = widget.current;
    if (!element) return;
    const root = document.documentElement;
    function reserveSpace() {
      root.style.setProperty("--assistant-occupied-height", `${element!.getBoundingClientRect().height}px`);
    }
    const observer = new ResizeObserver(reserveSpace);
    observer.observe(element);
    reserveSpace();
    function revealFocus(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement) || element!.contains(target) || target.closest("dialog")) return;
      const rect = target.getBoundingClientRect();
      const bounds = (customLauncher ? element!.firstElementChild ?? element! : element!).getBoundingClientRect();
      if (rect.bottom > bounds.top && (!customLauncher || (rect.left < bounds.right && rect.right > bounds.left))) {
        target.scrollIntoView({ block: "center" });
      }
    }
    document.addEventListener("focusin", revealFocus);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--assistant-occupied-height");
      document.removeEventListener("focusin", revealFocus);
    };
  }, [customLauncher]);
  useEffect(() => {
    if (history.current && lastMessageId) history.current.scrollTop = history.current.scrollHeight;
  }, [lastMessageId, open]);

  function update(patch: Partial<Conversation>) {
    const next = { ...current.current, open: current.current.open ?? defaultOpen, ...patch };
    current.current = next;
    setChat(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify({ open: next.open, started: next.started, size: next.size })); }
    catch { /* Keep the active conversation usable in memory. */ }
  }
  function openChat() {
    update({ open: true, started: true });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = current.current.draft.trim();
    if (message && await transport.send(message) && current.current.draft.trim() === message) update({ draft: "" });
  }
  return (
    <aside ref={widget} className={styles.widget + " ym-hide-content ym-disable-clickmap ym-disable-tracklink"} data-assistant="" data-open={open} data-size={view.size}
      aria-label={customLauncher && !open ? "Связь с гостями" : "Ассистент Рублевки"}
      onKeyDown={customLauncher && open ? (event) => {
        if (event.key === "Escape" && !photo.current?.open) update({ open: false });
      } : undefined}>
      {open ? (
        <section className={styles.panel}>
          <header className={styles.header}>
            {portraitButton}
            <strong>Ассистент «Рублевки»</strong>
            <div className={styles.controls}>
              <button type="button" aria-label="Уменьшить окно" disabled={view.size === 0} onClick={() => update({ size: view.size - 1 })}>−</button>
              <button type="button" aria-label="Увеличить окно" disabled={view.size === 2} onClick={() => update({ size: view.size + 1 })}>+</button>
              <button ref={minimize} type="button" aria-label="Свернуть диалог" onClick={() => update({ open: false })}>⌄</button>
            </div>
          </header>
          <div className={styles.history} ref={history} role="log" aria-label="История диалога">
            <div className={styles.message}>{transport.session?.greeting ? <p>{transport.session.greeting}</p> : <>
              <p>Добро пожаловать в волшебный мир «Рублевки»!</p>
              <p>Здесь у каждого гостя своя сказка. Одни приезжают, чтобы забыть о городской суете, насладиться тишиной вековых дубов и теплом уютного сруба. Другие — чтобы окунуться в вихрь ярких событий, веселья и незабываемых приключений!</p>
              <p><strong>Какой будет ваша сказка — тихой и уютной или яркой и головокружительной?</strong></p>
              <p>Перевернём первую страницу вместе! Я помогу подобрать отдых, домик или мероприятие именно для вас.</p></>}
            </div>
            {messages?.map((message) => (
              <div className={message.source === "guest" ? styles.reply : styles.answer} key={message.id}>
                {message.source === "staff" && <strong>Администратор</strong>}
                {message.text && <p>{message.text}</p>}
                {message.status === "failed" && <small>Ответ не получен.</small>}
                {message.cards.map((card, index) => (
                  <a className={styles.card} href={card.url} key={index}>
                    {card.photo && <Image unoptimized src={card.photo} width={76} height={52} alt="" />}
                    <span>{card.title}</span>
                  </a>
                ))}
              </div>
            ))}
          </div>
          {connected && !view.started ? (
            <div className={styles.form}>
              <button type="button" className={styles.reset} onClick={() => update({ started: true })}>Начать диалог</button>
            </div>
          ) : <form onSubmit={submit} className={styles.form + " ym-disable-submit"}>
            <small role="status">
              {transport.error || (transport.session?.available
                ? transport.dialog?.closed ? "Диалог завершён."
                  : transport.pending || transport.busy ? "Обрабатываем сообщение…"
                    : transport.dialog?.owner === "staff" ? "В диалоге администратор." : ""
                : transport.session?.unavailable || (connected ? "Подключаем чат…" : "Ассистент пока недоступен."))}
              {transport.session && !transport.session.available && <> <a href={transport.session.contact.url}>Связаться с администратором</a></>}
            </small>
            <input className="ym-disable-keys" aria-label="Ваше сообщение" placeholder="Ваше сообщение…" maxLength={2000} value={view.draft} disabled={!transport.session?.available || transport.dialog?.closed} onChange={(event) => update({ draft: event.target.value })} />
            <button type="submit" aria-label="Отправить сообщение" disabled={!view.draft.trim() || transport.dialog?.closed || transport.pending || transport.busy || !transport.session?.available}>↑</button>
            {transport.session?.available && <button type="button" className={styles.reset} disabled={transport.busy}
              onClick={() => { void transport.reset().then((reset) => { if (reset) update({ draft: "" }); }); }}>Новый диалог</button>}
          </form>}
        </section>
      ) : renderLauncher ? renderLauncher(openChat, view.open === false) : (
        <div className={styles.collapsed}>
          {portraitButton}
          <button type="button" className={styles.chatButton} aria-label="Открыть диалог с ассистентом" disabled={!chat} onClick={openChat}>Чат</button>
        </div>
      )}
      <dialog ref={photo} className={styles.photoDialog} aria-label="Фотография ассистента">
        <button type="button" className={styles.closePhoto} aria-label="Закрыть фотографию" onClick={() => photo.current?.close()}>×</button>
        {photoLoaded && <Image unoptimized src="/meropriyatiya/art/assistant-portrait.webp" width={1254} height={1254} alt="Портрет ассистента «Рублевки»" />}
      </dialog>
    </aside>
  );
}
