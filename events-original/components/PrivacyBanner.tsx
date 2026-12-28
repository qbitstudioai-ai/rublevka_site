"use client";

import { Suspense, useRef, useState, type FormEvent } from "react";
import { useRouter } from "@/components/public-navigation-runtime";
import { privacyLinks } from "../lib/shared/privacy-links";
import {
  analyticsPrivacyNotice, isPrivacyPreference, privacyChoicePath, privacyNotice,
  privacySettingsId, privacySettingsLinkId, type PrivacyPreference,
} from "../lib/shared/privacy-preference";
import { metrikaOrigin } from "../lib/shared/metrika";
import { Metrika, metrikaConsentChannel, stopMetrika } from "./Metrika";
import "./privacy-banner.css";

export function PrivacyBanner({ pending, returnTo, counterId, preference }: {
  pending: boolean;
  returnTo: string;
  counterId?: number;
  preference?: PrivacyPreference;
}) {
  const router = useRouter();
  const [submittedChoice, setSubmittedChoice] = useState<PrivacyPreference>();
  const saving = useRef(false);
  const choice = submittedChoice ?? preference;
  const analyticsAccepted = choice === "accepted-analytics";
  const action = privacyChoicePath + "?next=" + encodeURIComponent(returnTo);

  async function submitPreference(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const { pathname, search, hash } = location;
    const fragment = hash === "#" + privacySettingsId ? "" : hash;
    form.action = privacyChoicePath + "?next=" + encodeURIComponent(pathname + search + fragment);
    if (!counterId || location.origin !== metrikaOrigin || window.top !== window) return;

    const button = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(form, button ?? undefined);
    const selected = data.get("preference");
    if (!isPrivacyPreference(selected)) return;
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    if (selected === "declined") {
      stopMetrika(counterId, true);
      setSubmittedChoice(selected);
    }

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
        redirect: "error",
      });
      if (response.status !== 204) throw new Error("Unable to save privacy preference");
    } catch {
      // Preserve the native POST and redirect when the inline save fails.
      const fallback = document.createElement("input");
      fallback.type = "hidden";
      fallback.name = "preference";
      fallback.value = selected;
      form.append(fallback);
      form.submit();
      return;
    } finally {
      saving.current = false;
    }

    setSubmittedChoice(selected);
    if (hash === "#" + privacySettingsId) history.replaceState(null, "", pathname + search);
    if (selected === "declined") {
      if (typeof BroadcastChannel === "function") {
        const channel = new BroadcastChannel(metrikaConsentChannel);
        channel.postMessage("declined");
        channel.close();
      }
      if (analyticsAccepted) {
        location.reload();
        return;
      }
    }
    router.refresh();
  }

  return (
    <>
      {counterId && <Suspense fallback={null}>
        <Metrika id={counterId} accepted={analyticsAccepted} declined={choice === "declined"} />
      </Suspense>}
      <aside id={privacySettingsId} className="privacy-banner ym-hide-content ym-disable-clickmap ym-disable-tracklink"
        data-pending={!submittedChoice && (pending || (!!counterId && choice === "accepted"))}
        aria-labelledby="privacy-banner-title" tabIndex={-1}>
        <div>
          <h2 id="privacy-banner-title">Настройки конфиденциальности</h2>
          <p>{counterId ? analyticsPrivacyNotice : privacyNotice}</p>
          <ul>
            {privacyLinks.map(({ href, label }) => <li key={href}><a href={href}>{label}</a></li>)}
          </ul>
        </div>
        <form method="post" action={action} onSubmit={submitPreference} className="ym-disable-submit">
          <button name="preference" value={counterId ? "accepted-analytics" : "accepted"}>
            {counterId ? "Разрешить аналитику" : "Принять"}
          </button>
          <button name="preference" value="declined">Только необходимые</button>
        </form>
        <a className="privacy-banner-close" href={"#" + privacySettingsLinkId} aria-label="Закрыть настройки">×</a>
      </aside>
    </>
  );
}
