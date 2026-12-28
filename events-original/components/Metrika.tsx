"use client";

import { useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "@/components/public-navigation-runtime";
import { isMetrikaCookie, isMetrikaDetail, isMetrikaPath, metrikaOrigin } from "../lib/shared/metrika";
import { privacyChoicePath, privacySettingsId, privacySettingsLinkId } from "../lib/shared/privacy-preference";

type Command = [id: number, method: "init" | "hit" | "extLink" | "destruct", ...args: unknown[]];
type MetrikaAPI = ((...command: Command) => void) & { a?: Command[]; l?: number };
type CounterWindow = Window & { ym?: MetrikaAPI };
const scope = () => window as CounterWindow;

const safeFragments = new Set(["", "#" + privacySettingsId, "#" + privacySettingsLinkId]);
const trackedLinkOrigins = new Set(["https://t.me", "https://vk.com", "https://yandex.ru", "https://wa.me"]);

export const metrikaConsentChannel = "rublevka-privacy-preference";

function publicPage(url: URL) {
  if (url.origin === metrikaOrigin && safeFragments.has(url.hash) && isMetrikaPath(url.pathname, url.search)) {
    return url.origin + url.pathname;
  }
}

function currentPage() {
  const page = publicPage(new URL(location.href));
  if (!isMetrikaDetail(location.pathname)) return page;
  // A matching canonical is emitted by the published detail, not by an arbitrary slug or 404.
  return document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href === page ? page : undefined;
}

function safeReferrer() {
  if (!document.referrer) return "";
  const referrer = new URL(document.referrer);
  if (referrer.origin === metrikaOrigin) return publicPage(referrer);
  // The SDK can also read document.referrer directly. Accept only origin-only external referrers.
  if (["http:", "https:"].includes(referrer.protocol) && referrer.href === referrer.origin + "/") return "";
}

type Counter = { script: HTMLScriptElement; ready: boolean; lastPage?: string };
let counter: Counter | undefined;

function callCounter(...command: Command) {
  try {
    const ym = scope().ym;
    if (!ym) return false;
    ym(...command);
    return true;
  } catch {
    return false;
  }
}

export function stopMetrika(id: number, erase = false) {
  const api = scope();
  Reflect.set(api, `disableYaCounter${id}`, true);
  const previous = counter;
  counter = undefined;
  if (previous?.ready) {
    callCounter(id, "destruct");
    if (api.ym?.a) api.ym.a = api.ym.a.filter(([queuedId]) => queuedId !== id);
  }
  if (previous) {
    previous.script.onload = null;
    previous.script.onerror = null;
    previous.script.remove();
  }
  if (!erase || location.origin !== metrikaOrigin || window.top !== window) return;

  for (const cookie of document.cookie.split(";")) {
    const name = cookie.trim().split("=", 1)[0];
    if (!isMetrikaCookie(name)) continue;
    for (const domain of ["", "; Domain=rublevka34.com"]) {
      document.cookie = `${name}=; Max-Age=0; Path=/; Secure${domain}`;
    }
  }
  for (const storageName of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[storageName];
      for (const key of Object.keys(storage)) {
        if (key.startsWith("_ym_") || key.startsWith(`_ym${id}_`) || key === "zz") storage.removeItem(key);
      }
    } catch {
      // Storage may already be blocked by browser privacy settings.
    }
  }
}

function reportPage(id: number, active: Counter, page: string, referer: string) {
  if (active.lastPage === page) return;
  if (callCounter(id, "hit", page, { referer: active.lastPage ?? referer })) active.lastPage = page;
}

function syncMetrika(id: number, accepted: boolean) {
  if (location.origin !== metrikaOrigin || window.top !== window) return;
  const page = accepted ? currentPage() : undefined;
  const referer = safeReferrer();
  if (!page || referer === undefined) {
    if (counter) stopMetrika(id);
    return;
  }
  if (counter) {
    if (counter.ready) reportPage(id, counter, page, referer);
    return;
  }

  const api = scope();
  Reflect.set(api, `disableYaCounter${id}`, false);
  if (!api.ym) {
    const queue: MetrikaAPI = (...command) => (queue.a ??= []).push(command);
    queue.l = Date.now();
    api.ym = queue;
  }

  const script = document.createElement("script");
  const active = { script, ready: false };
  counter = active;
  script.src = `https://mc.yandex.ru/metrika/tag.js?id=${id}`;
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.onerror = () => {
    if (counter === active) stopMetrika(id);
  };
  script.onload = () => {
    if (counter !== active) return;
    const pageAtLoad = currentPage();
    if (!pageAtLoad) {
      stopMetrika(id);
      return;
    }
    active.ready = callCounter(id, "init", {
      defer: true,
      webvisor: false,
      clickmap: true,
      accurateTrackBounce: true,
      trackHash: false,
      trackLinks: false,
      sendTitle: false,
    });
    if (active.ready) reportPage(id, active, pageAtLoad, referer);
    else stopMetrika(id);
  };
  document.head.append(script);
}

export function Metrika({ id, accepted, declined }: { id: number; accepted: boolean; declined: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();

  useLayoutEffect(() => {
    if (declined || !accepted || !publicPage(new URL(location.href))) {
      stopMetrika(id, declined);
      return;
    }
    if (isMetrikaDetail(location.pathname) && !currentPage()) {
      stopMetrika(id);
      // App Router may stream canonical metadata after the layout has mounted.
      const observer = new MutationObserver(() => {
        if (!currentPage()) return;
        observer.disconnect();
        syncMetrika(id, true);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
    // Let React finish mounting the layout before adding a vendor script.
    let active = true;
    queueMicrotask(() => { if (active) syncMetrika(id, true); });
    return () => { active = false; };
  }, [id, accepted, declined, pathname, search]);

  useLayoutEffect(() => {
    if (location.origin !== metrikaOrigin || window.top !== window) return;
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(metrikaConsentChannel) : undefined;
    const onHashChange = () => syncMetrika(id, accepted);
    const onRestore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      stopMetrika(id);
      location.reload();
    };
    const onLink = (event: MouseEvent) => {
      if (!counter?.ready || !currentPage() || !(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.closest("form, .ym-disable-tracklink") ||
          !URL.canParse(anchor.href)) return;
      const target = new URL(anchor.href);
      if (trackedLinkOrigins.has(target.origin) && !target.username && !target.password) {
        callCounter(id, "extLink", target.origin + "/");
      }
    };
    const onVisibilityChange = async () => {
      if (!accepted || document.visibilityState !== "visible") return;
      try {
        const response = await fetch(privacyChoicePath, { headers: { Accept: "application/json" }, cache: "no-store" });
        if (response.ok && (await response.json()).analyticsAccepted) return;
      } catch {
        // The last confirmed choice is retained until the site can be reached.
        return;
      }
      stopMetrika(id, true);
      location.reload();
    };
    if (channel) channel.onmessage = ({ data }) => {
      if (data !== "declined") return;
      stopMetrika(id, true);
      location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("pageshow", onRestore);
    document.addEventListener("click", onLink);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      channel?.close();
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("pageshow", onRestore);
      document.removeEventListener("click", onLink);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [accepted, id]);

  useLayoutEffect(() => () => stopMetrika(id), [id]);
  return null;
}
