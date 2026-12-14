"use client";

import Link from "next/link";
import Script from "next/script";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { miniAppPath, miniAppHref, miniAppCardHref, miniAppEventsPath } from "@/content/miniapp";
import { roomLabels } from "@/content/stay-request";
import { privacyChoicePath } from "@/server/privacy-preference";
import { privacyLinks } from "../../../events-original/lib/shared/privacy-links";
import type { RegistrationReceipt } from "../../../events-original/lib/types";
import { ChatError, openMiniApp, type MiniAppSession } from "./assistant-client";

type Insets = Partial<Record<"top" | "right" | "bottom" | "left", number>>;
type Telegram = {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  viewportStableHeight?: number;
  safeAreaInset?: Insets;
  contentSafeAreaInset?: Insets;
  openLink?: (url: string) => void;
  openTelegramLink?: (url: string) => void;
  onEvent?: (event: string, handler: () => void) => void;
  offEvent?: (event: string, handler: () => void) => void;
  BackButton?: {
    show?: () => void; hide?: () => void;
    onClick?: (handler: () => void) => void; offClick?: (handler: () => void) => void;
  };
};
function sdk() {
  return (window as Window & { Telegram?: { WebApp?: Telegram } }).Telegram?.WebApp;
}

const outsideTelegram = "Откройте Mini App из Telegram, чтобы продолжить переписку.";
const connecting = "Подключаем Telegram…";
const launch = createContext<{
  status: string; proof: string; session: MiniAppSession | null; contextPath: string;
  eventReceipts: ReadonlyMap<number, RegistrationReceipt>;
  rememberReceipt: (eventId: number, receipt: RegistrationReceipt | null) => void;
}>({
  status: connecting, proof: "", session: null, contextPath: "/",
  eventReceipts: new Map(), rememberReceipt: () => {},
});
export const useMiniAppLaunch = () => useContext(launch);
const assistant = miniAppPath + "/assistant";
const tabs = [
  { href: miniAppPath, label: "Главная" }, { href: miniAppHref("/karta"), label: "Карта" },
  { href: miniAppHref("/meropriyatiya"), label: "Афиша" }, { href: assistant, label: "Ассистент" },
];
const observeHydration = () => () => {};
const browserReady = () => true;
const serverReady = () => false;

export function TelegramShell({ children, preference }: { children: ReactNode; preference: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const legal = privacyLinks.some(({ href }) => miniAppHref(href) === pathname);
  const hydrated = useSyncExternalStore(observeHydration, browserReady, serverReady);
  const shell = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const currentPath = useRef(pathname);
  const scrollTops = useRef(new Map<string, number>());
  const historyPaths = useRef(new Map<number, string>());
  const lastCatalog = useRef("/");
  const [initData, setInitData] = useState<string | null>(null);
  const [catalogContext, setCatalogContext] = useState("/");
  const [eventReceipts, setEventReceipts] = useState(new Map<number, RegistrationReceipt>());
  const [authorization, setAuthorization] = useState<{ proof: string; session: MiniAppSession | null; status: string }>(
    { proof: "", session: null, status: connecting });

  useEffect(() => {
    if (initData === null) return;
    const app = sdk();
    if (!app) return;
    const root = shell.current;
    const view = window.visualViewport;
    const updateSize = () => {
      if (!root) return;
      const height = Math.min(view?.height ?? innerHeight, app.viewportStableHeight || innerHeight);
      root.style.setProperty("--mini-height", height + "px");
      for (const edge of ["top", "right", "bottom", "left"] as const) {
        const inset = (app.safeAreaInset?.[edge] ?? 0) + (app.contentSafeAreaInset?.[edge] ?? 0);
        root.style.setProperty("--mini-safe-" + edge, Math.max(0, inset) + "px");
      }
    };
    const events = ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged"];
    app.ready?.();
    if (app.initData) app.expand?.();
    updateSize();
    for (const event of events) app.onEvent?.(event, updateSize);
    view?.addEventListener("resize", updateSize);
    window.addEventListener("resize", updateSize);
    return () => {
      for (const event of events) app.offEvent?.(event, updateSize);
      view?.removeEventListener("resize", updateSize);
      window.removeEventListener("resize", updateSize);
    };
  }, [initData]);

  useEffect(() => {
    if (!preference || initData === null) return;
    let active = true;
    const proof = new URLSearchParams(initData).get("signature");
    if (proof) {
      void openMiniApp(initData).then((session) => {
        if (active) setAuthorization({ proof, session, status: "" });
      }, (error: unknown) => {
        if (active) setAuthorization({ proof: "", session: null, status: error instanceof ChatError && [401, 409].includes(error.status)
          ? "Откройте Mini App заново из Telegram." : "Ассистент временно недоступен." });
      });
    } else {
      Promise.resolve().then(() => {
        if (active) setAuthorization({ proof: "", session: null, status: initData ? "Обновите Telegram и откройте Mini App заново." : outsideTelegram });
      });
    }
    return () => { active = false; };
  }, [initData, preference]);

  useLayoutEffect(() => {
    const state = history.state ?? {};
    const room = pathname === miniAppHref("/prozhivanie") ? new URLSearchParams(location.search).get("room") : null;
    const stayCard = room && Object.hasOwn(roomLabels, room) ? document.getElementById(room) : null;
    if (currentPath.current !== pathname) {
      currentPath.current = pathname;
      position.current = typeof state.rublevkaMiniApp === "number" ? state.rublevkaMiniApp : position.current + 1;
      const byId = stayCard ?? document.getElementById(location.hash.slice(1));
      const top = scrollTops.current.get(pathname);
      if (top === undefined && byId) byId.scrollIntoView();
      else scroll.current?.scrollTo(0, top ?? 0);
    } else {
      if (typeof state.rublevkaMiniApp === "number") position.current = state.rublevkaMiniApp;
      if (!historyPaths.current.has(position.current)) stayCard?.scrollIntoView();
    }
    if (state.rublevkaMiniApp !== position.current) history.replaceState({ ...state, rublevkaMiniApp: position.current }, "");
    historyPaths.current.set(position.current, pathname);
    if (pathname !== assistant) {
      lastCatalog.current = ["/payment/", "/ticket/"].some((part) => pathname.startsWith(miniAppEventsPath + part)) ? "/meropriyatiya" :
        pathname.slice(miniAppPath.length) || "/";
    }
  }, [pathname]);

  useEffect(() => {
    if (!initData) return;
    const app = sdk();
    if (!app?.BackButton || app.isVersionAtLeast?.("6.1") === false) return;
    const back = app.BackButton;
    const handleBack = () => {
      const dialog = shell.current?.querySelector<HTMLDialogElement>("dialog[open]");
      if (dialog) {
        dialog.close();
        return;
      }
      if (position.current > 0) router.back();
      else {
        position.current = -1;
        router.replace(pathname.startsWith(miniAppEventsPath + "/") ? miniAppEventsPath : miniAppPath, { scroll: false });
      }
    };
    if (pathname === miniAppPath && position.current === 0) back.hide?.();
    else back.show?.();
    back.onClick?.(handleBack);
    return () => back.offClick?.(handleBack);
  }, [pathname, router, initData]);

  function rememberReceipt(eventId: number, receipt: RegistrationReceipt | null) {
    setEventReceipts((current) => {
      const next = new Map(current);
      if (receipt) next.set(eventId, receipt);
      else next.delete(eventId);
      return next;
    });
  }

  function returnToPrevious(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-mini-return]");
    if (link && position.current > 0 && historyPaths.current.get(position.current - 1) === link.pathname) {
      event.preventDefault();
      router.back();
    }
  }

  function followLink(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest("a[href]") as HTMLAnchorElement | null;
    if (!link || link.hasAttribute("download")) return;
    const url = new URL(link.href);
    if (link.hasAttribute("data-mini-external") && url.origin === location.origin) {
      const app = sdk();
      if (initData && app?.openLink) {
        try { app.openLink(url.href); event.preventDefault(); }
        catch { /* Leave the normal browser link available in older clients. */ }
      }
      return;
    }
    if (url.origin === location.origin) {
      const internal = miniAppCardHref(url.href, location.origin);
      if (internal && (url.pathname !== pathname || link.target === "_blank")) {
        event.preventDefault();
        router.push(internal, { scroll: false });
      } else if (link.target === "_blank") {
        event.preventDefault();
      }
      return;
    }
    if (!initData || !["https:", "http:"].includes(url.protocol)) return;
    const app = sdk();
    const { hostname, href } = url;
    const method = hostname === "t.me" ? app?.openTelegramLink : app?.openLink;
    if (!method) return;
    try { method.call(app, href); event.preventDefault(); }
    catch { /* Older clients can fall back to the browser link. */ }
  }

  return (
    <div className="mini-app" ref={shell} onClick={followLink} onClickCapture={returnToPrevious}>
      <Script src="https://telegram.org/js/telegram-web-app.js?65" strategy="afterInteractive"
        onReady={() => setInitData(sdk()?.initData || "")} onError={() => setInitData("")} />
      <launch.Provider value={{ ...authorization, contextPath: catalogContext, eventReceipts, rememberReceipt }}>
        <div className="mini-scroll" ref={scroll}
          onScroll={(event) => scrollTops.current.set(currentPath.current, event.currentTarget.scrollTop)}>
          {preference || legal ? (
            <>
              {!preference && <Link className="mini-privacy-back" href={miniAppPath} scroll={false}
                onNavigate={(event) => {
                  if (position.current > 0) { event.preventDefault(); router.back(); }
                }}>← К настройкам конфиденциальности</Link>}
              {children}
            </>
          ) : (
            <main className="mini-content mini-privacy">
              <h1>Настройки конфиденциальности</h1>
              <p>Ознакомьтесь с документами и выберите, разрешаете ли вы необязательные cookie.</p>
              <nav className="mini-legal-links" aria-label="Документы">
                {privacyLinks.map(({ href, label }) => <Link key={href} href={miniAppHref(href)} scroll={false}>{label}</Link>)}
              </nav>
              <form action={privacyChoicePath + "?next=" + encodeURIComponent(pathname)} method="post"
                onSubmit={(event) => {
                  event.currentTarget.action = privacyChoicePath + "?next=" + encodeURIComponent(location.pathname + location.search) + location.hash;
                }}>
                <button className="mini-primary" name="preference" value="accepted" disabled={!hydrated}>Принять</button>
                <button className="mini-primary" name="preference" value="declined" disabled={!hydrated}>Продолжить без необязательных cookie</button>
              </form>
            </main>
          )}
        </div>
        {preference && <nav className="mini-tabs" aria-label="Навигация Mini App">
          {tabs.map(({ href, label }) => (
            <Link key={href} href={href} prefetch={false} scroll={false}
              aria-current={pathname === href ? "page" : href === miniAppEventsPath && pathname.startsWith(href + "/") ? "location" : undefined}
              onClick={href === assistant ? () => setCatalogContext(lastCatalog.current) : undefined}
            >{label}</Link>
          ))}
        </nav>}
      </launch.Provider>
    </div>
  );
}
