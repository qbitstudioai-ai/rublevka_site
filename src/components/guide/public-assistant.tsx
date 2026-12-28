"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { miniAppPath, rublevkaTelegramBotUrl } from "@/content/miniapp";
import { GuestAssistant } from "../../../events-original/components/GuestAssistant";
import styles from "./public-assistant.module.css";

type Props = { webEnabled: boolean; maxUrl?: string; telegramEnabled: boolean };
type Channel = {
  id: "web" | "max" | "telegram";
  label: string;
  description: string;
} & ({ href: string } | { onClick: () => void });

function ContactIcon({ kind }: { kind: Channel["id"] }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {kind === "telegram" ? (
        <path d="M21 3.3 2.8 10.4c-1.1.4-1.1 1.1-.2 1.4l4.7 1.5L18.2 6.5c.5-.3.9-.1.5.2l-8.8 8-.4 4.7c.5 0 .7-.2 1-.5l2.2-2.1 4.6 3.4c.9.5 1.5.3 1.7-.8l3.1-14.7c.3-1.3-.5-1.8-1.1-1.4Z" />
      ) : kind === "max" ? (
        <path d="M12 2a10 10 0 0 0-9 14.4L2 22l5.5-1.1A10 10 0 1 0 12 2Zm.1 3.8a6.1 6.1 0 1 1-3.1 11.4l-2.7.5.5-2.7a6.1 6.1 0 0 1 5.3-9.2Z" />
      ) : (
        <path d="M4 3h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8l-5 3V5a2 2 0 0 1 1-2Zm3 6v2h10V9Zm0 4v2h7v-2Z" />
      )}
    </svg>
  );
}

function ContactLauncher({ maxUrl, telegramEnabled, openChat, restoreFocus = false }: Omit<Props, "webEnabled"> & {
  openChat?: () => void;
  restoreFocus?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const panel = useId();
  const attachTrigger = useCallback((button: HTMLButtonElement | null) => {
    trigger.current = button;
    if (restoreFocus) button?.focus();
  }, [restoreFocus]);

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  const channels: Channel[] = [];
  if (openChat) channels.push({ id: "web", label: "Чат на сайте", description: "Ассистент «Рублевки»", onClick: openChat });
  if (maxUrl) channels.push({ id: "max", label: "Написать в MAX", description: "Ответит администратор", href: maxUrl });
  if (telegramEnabled) channels.push({ id: "telegram", label: "Бот в Telegram", description: "Ассистент «Рублевки»", href: rublevkaTelegramBotUrl });

  if (channels.length === 0) return null;
  const [first] = channels;
  if (channels.length === 1) {
    const label = <><ContactIcon kind={first.id} />{first.label}</>;
    return (
      <div className={styles.launcher}>
        {"href" in first
          ? <a className={styles.trigger} href={first.href} target="_blank" rel="noopener noreferrer">{label}</a>
          : <button ref={attachTrigger} className={styles.trigger} type="button" onClick={first.onClick}>{label}</button>}
      </div>
    );
  }

  return (
    <div ref={root} className={styles.launcher} onKeyDown={(event) => {
      if (expanded && event.key === "Escape") {
        event.stopPropagation();
        setExpanded(false);
        trigger.current?.focus();
      }
    }} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
    }}>
      <button ref={attachTrigger} className={styles.trigger} type="button" aria-expanded={expanded} aria-controls={panel}
        onClick={() => setExpanded(!expanded)}>
        <ContactIcon kind="web" /> Связаться
        <span className={styles.caret} aria-hidden="true" />
      </button>
      <ul id={panel} className={styles.panel} hidden={!expanded}>
        {channels.map((channel) => {
          const label = (
            <>
              <span className={styles.icon}><ContactIcon kind={channel.id} /></span>
              <span><strong>{channel.label}</strong><small>{channel.description}</small></span>
            </>
          );
          return (
            <li key={channel.id}>
              {"href" in channel
                ? <a className={styles.option} href={channel.href} target="_blank" rel="noopener noreferrer"
                    onClick={() => { setExpanded(false); trigger.current?.focus(); }}>{label}</a>
                : <button className={styles.option} type="button" onClick={channel.onClick}>{label}</button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PublicAssistant({ webEnabled, maxUrl, telegramEnabled }: Props) {
  const path = usePathname();
  if (path === miniAppPath || path.startsWith(miniAppPath + "/")) return null;
  if (webEnabled) {
    return <GuestAssistant defaultOpen={false} renderLauncher={(openChat, restoreFocus) => (
      <ContactLauncher maxUrl={maxUrl} telegramEnabled={telegramEnabled} openChat={openChat} restoreFocus={restoreFocus} />
    )} />;
  }
  if (!maxUrl && !telegramEnabled) return null;
  return (
    <aside className={styles.standalone} aria-label="Связь с гостями">
      <ContactLauncher maxUrl={maxUrl} telegramEnabled={telegramEnabled} />
    </aside>
  );
}
