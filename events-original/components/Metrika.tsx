"use client";

import { useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "@/components/public-navigation-runtime";
import {
  isMetrikaCookie, isMetrikaDetail, isMetrikaPath, metrikaAdvertisingSearch, metrikaCommercialGoal, metrikaOrigin,
  metrikaReferrer, type MetrikaUtmValues,
} from "../lib/shared/metrika";
import { privacyChoicePath, privacySettingsId, privacySettingsLinkId } from "../lib/shared/privacy-preference";

type Command = [id: number, method: "init" | "hit" | "extLink" | "destruct", ...args: unknown[]]
  | [id: number, method: "reachGoal", goal: ConversionGoal];
type ConversionGoal = "request_success" | "event_registration_success" | NonNullable<ReturnType<typeof metrikaCommercialGoal>>;
type MetrikaAPI = ((...command: Command) => void) & { a?: Command[]; l?: number };
type CounterWindow = Window & { ym?: MetrikaAPI; navigation?: EventTarget };
type NavigationEvent = Event & { destination: { url: string; sameDocument: boolean } };
const scope = () => window as CounterWindow;

const safeFragments = new Set(["", "#registration", "#" + privacySettingsId, "#" + privacySettingsLinkId]);
const trackedLinkOrigins = new Set(["https://t.me", "https://vk.com", "https://yandex.ru", "https://wa.me"]);

export const metrikaConsentChannel = "rublevka-privacy-preference";

function publicPage(url: URL, approved: MetrikaUtmValues) {
  if (url.origin === metrikaOrigin && safeFragments.has(url.hash) && isMetrikaPath(url.pathname, url.search, approved)) {
    return url.origin + url.pathname + url.search;
  }
}

function currentPage(approved: MetrikaUtmValues) {
  const page = publicPage(new URL(location.href), approved);
  if (!isMetrikaDetail(location.pathname)) return page;
  // A matching canonical is emitted by the published detail, not by an arbitrary slug or 404.
  return document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href === location.origin + location.pathname
    ? page : undefined;
}

type DocumentEntry = { campaign: string; referrer: string; blocked: boolean; lastPage?: string };
let entry: DocumentEntry | undefined;

function documentEntry(approved: MetrikaUtmValues) {
  if (entry) return entry;
  const landing = new URL(performance.getEntriesByType("navigation")[0]?.name || location.href);
  const allowed = publicPage(landing, approved);
  const referrer = metrikaReferrer(document.referrer, approved);
  // The SDK can read the original address through Navigation Timing after an SPA transition.
  entry = { campaign: allowed ? landing.search : "", referrer: referrer ?? "", blocked: !allowed || referrer === undefined };
  return entry;
}

type Counter = { id: number; approved: MetrikaUtmValues; script?: HTMLScriptElement; ready: boolean };
let counter: Counter | undefined;
let libraryLoaded = false;
let bootstrapAPI: MetrikaAPI | undefined;
let failedPage: string | undefined;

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

async function analyticsConsentIsCurrent() {
  const response = await fetch(privacyChoicePath, {
    headers: { Accept: "application/json" }, cache: "no-store", referrerPolicy: "no-referrer",
  });
  return response.ok && (await response.json()).analyticsAccepted === true;
}

export async function reportMetrikaGoal(goal: ConversionGoal, submittedPath: string) {
  const active = counter;
  if (!active?.ready || location.pathname !== submittedPath) return;
  const page = currentPage(active.approved);
  if (!page || page !== entry?.lastPage) return;

  try {
    // The HttpOnly choice may have expired while the registration form was open.
    if (await analyticsConsentIsCurrent() && counter === active && page === currentPage(active.approved)) {
      callCounter(active.id, "reachGoal", goal);
    }
  } catch {
    // A failed consent check must not send a goal or affect the registration.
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
  if (previous?.script) {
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

function reportPage(id: number, visit: DocumentEntry, page: string, approved: MetrikaUtmValues) {
  if (visit.lastPage === page) return;
  const destination = new URL(page);
  if (!visit.lastPage && visit.campaign && metrikaAdvertisingSearch(visit.campaign, approved)) {
    destination.search = visit.campaign;
  }
  const referer = visit.lastPage?.split("?", 1)[0] ?? visit.referrer;
  if (callCounter(id, "hit", destination.href, { referer })) visit.lastPage = page;
}

function syncMetrika(id: number, accepted: boolean, approved: MetrikaUtmValues) {
  if (location.origin !== metrikaOrigin || window.top !== window || !scope().navigation) return;
  const visit = documentEntry(approved);
  const page = accepted && !visit.blocked ? currentPage(approved) : undefined;
  if (!page) {
    if (counter) stopMetrika(id);
    return;
  }
  if (counter) {
    if (counter.ready) reportPage(id, visit, page, approved);
    return;
  }
  if (failedPage === page) return;

  const api = scope();
  Reflect.set(api, `disableYaCounter${id}`, false);
  if (!api.ym) {
    const queue: MetrikaAPI = (...command) => (queue.a ??= []).push(command);
    queue.l = Date.now();
    bootstrapAPI = queue;
    api.ym = queue;
  }

  const active: Counter = { id, approved, ready: false };
  counter = active;
  function initialize() {
    if (counter !== active) return;
    const pageAtLoad = !visit.blocked && currentPage(approved);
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
    if (active.ready) reportPage(id, visit, pageAtLoad, approved);
    else stopMetrika(id);
  }
  if (libraryLoaded) {
    initialize();
    return;
  }
  const script = document.createElement("script");
  active.script = script;
  script.src = `https://mc.yandex.ru/metrika/tag.js?id=${id}`;
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.onerror = () => {
    if (counter === active) {
      // A server refresh after consent must not retry a blocked tag on the same address.
      failedPage = page;
      stopMetrika(id);
    }
  };
  script.onload = () => {
    if (counter !== active) return;
    libraryLoaded = true;
    initialize();
  };
  document.head.append(script);
}

export function Metrika({ id, accepted, declined, approved }: {
  id: number; accepted: boolean; declined: boolean; approved: MetrikaUtmValues;
}) {
  const pathname = usePathname();
  const search = useSearchParams();

  useLayoutEffect(() => {
    if (location.origin !== metrikaOrigin || window.top !== window) return;
    const navigation = scope().navigation;
    const visit = documentEntry(approved);
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(metrikaConsentChannel) : undefined;
    let commercialConsentConfirmed = accepted;
    const onNavigate = (event: Event) => {
      const { destination } = event as NavigationEvent;
      const target = new URL(destination.url);
      if (!publicPage(target, approved)) {
        if (destination.sameDocument) visit.blocked = true;
        stopMetrika(id);
      } else if (target.pathname !== location.pathname && isMetrikaDetail(target.pathname)) {
        // The destination slug can only be trusted once its canonical has rendered.
        stopMetrika(id);
      }
    };
    const onHashChange = () => syncMetrika(id, accepted, approved);
    const onRestore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      stopMetrika(id);
      location.reload();
    };
    const onLink = (event: MouseEvent) => {
      if (!counter?.ready || !currentPage(approved) || !(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.closest("form, .ym-disable-tracklink") ||
          !URL.canParse(anchor.href)) return;
      const target = new URL(anchor.href);
      if (trackedLinkOrigins.has(target.origin) && !target.username && !target.password) {
        callCounter(id, "extLink", target.origin + "/");
      }
    };
    const onCommercialLink = (event: MouseEvent) => {
      if (!commercialConsentConfirmed || document.visibilityState !== "visible" || !counter?.ready ||
          visit.blocked || event.defaultPrevented || !event.isTrusted ||
          event.button !== 0 || event.altKey || !(event.target instanceof Element)) return;
      const ym = scope().ym;
      // The SDK can keep the bootstrap function and attach its dispatcher to the queue.
      if (!ym || (ym === bootstrapAPI && (!ym.a || ym.a.push === Array.prototype.push))) return;
      const page = currentPage(approved);
      if (!page || visit.lastPage !== page) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") ||
          anchor.closest("form, .ym-disable-tracklink, .ym-hide-content") || !URL.canParse(anchor.href)) return;
      const goal = metrikaCommercialGoal(new URL(anchor.href));
      if (goal) callCounter(id, "reachGoal", goal);
    };
    const onVisibilityChange = async () => {
      if (!accepted || document.visibilityState !== "visible") return;
      commercialConsentConfirmed = false;
      try {
        if (await analyticsConsentIsCurrent()) {
          commercialConsentConfirmed = true;
          return;
        }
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
    navigation?.addEventListener("navigate", onNavigate);
    // Capture before Next links change the address and stop the counter on excluded routes.
    document.addEventListener("click", onCommercialLink, true);
    document.addEventListener("click", onLink);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      channel?.close();
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("pageshow", onRestore);
      navigation?.removeEventListener("navigate", onNavigate);
      document.removeEventListener("click", onCommercialLink, true);
      document.removeEventListener("click", onLink);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [accepted, approved, id]);

  useLayoutEffect(() => {
    const publicAddress = publicPage(new URL(location.href), approved);
    if (!publicAddress && entry) entry.blocked = true;
    if (declined || !accepted || !publicAddress || entry?.blocked) {
      stopMetrika(id, declined);
      return;
    }
    if (isMetrikaDetail(location.pathname) && !currentPage(approved)) {
      stopMetrika(id);
      // App Router may stream canonical metadata after the layout has mounted.
      const observer = new MutationObserver(() => {
        if (!currentPage(approved)) return;
        observer.disconnect();
        syncMetrika(id, true, approved);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
    // Let React finish mounting the layout before adding a vendor script.
    let active = true;
    queueMicrotask(() => { if (active) syncMetrika(id, true, approved); });
    return () => { active = false; };
  }, [id, accepted, approved, declined, pathname, search]);

  useLayoutEffect(() => () => stopMetrika(id), [id]);
  return null;
}
