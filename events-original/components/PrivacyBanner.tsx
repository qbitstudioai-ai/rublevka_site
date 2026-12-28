"use client";

import { Suspense, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "@/components/public-navigation-runtime";
import { privacyLinks } from "../lib/shared/privacy-links";
import {
  analyticsConsentText, analyticsPrivacyNotice, isPrivacyPreference, privacyChoicePath, privacyNotice,
  privacySettingsId, privacySettingsLinkId, type PrivacyPreference,
} from "../lib/shared/privacy-preference";
import { metrikaOrigin, type MetrikaUtmValues } from "../lib/shared/metrika";
import { Metrika, metrikaConsentChannel, stopMetrika } from "./Metrika";
import "./privacy-banner.css";

const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function PrivacyBanner({ pending, returnTo, counterId, utmValues, preference }: {
  pending: boolean;
  returnTo: string;
  counterId?: number;
  utmValues: MetrikaUtmValues;
  preference?: PrivacyPreference;
}) {
  const router = useRouter();
  const [submittedChoice, setSubmittedChoice] = useState<PrivacyPreference>();
  const saving = useRef(false);
  const choice = submittedChoice ?? preference;
  const analyticsAccepted = choice === "accepted-analytics";
  const hydrated = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const inline = hydrated && !!counterId && location.origin === metrikaOrigin && window.top === window;
  const action = privacyChoicePath + "?next=" + encodeURIComponent(returnTo);
  const acceptValue = counterId ? "accepted-analytics" : "accepted";

  function formDestination() {
    const { pathname, search, hash } = location;
    const fragment = hash === "#" + privacySettingsId ? "" : hash;
    return privacyChoicePath + "?next=" + encodeURIComponent(pathname + search + fragment);
  }

  async function savePreference(form: HTMLFormElement | null, selected: string) {
    if (!form || !counterId || !isPrivacyPreference(selected) || saving.current) return;
    saving.current = true;
    form.action = formDestination();
    const data = new FormData(form);
    data.set("preference", selected);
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
    if (location.hash === "#" + privacySettingsId) {
      history.replaceState(null, "", location.pathname + location.search);
    }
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
        <Metrika id={counterId} approved={utmValues} accepted={analyticsAccepted} declined={choice === "declined"} />
      </Suspense>}
      <aside id={privacySettingsId} className="privacy-banner ym-hide-content ym-disable-clickmap ym-disable-tracklink"
        data-pending={!submittedChoice && (pending || (!!counterId && choice === "accepted"))}
        data-analytics={counterId ? "" : undefined}
        aria-labelledby="privacy-banner-title" tabIndex={-1}>
        <div className="privacy-banner-copy" role={counterId ? "region" : undefined} tabIndex={counterId ? 0 : undefined}
          aria-label={counterId ? "Уведомление и согласие на аналитику" : undefined}>
          <h2 id="privacy-banner-title">Настройки конфиденциальности</h2>
          <div className="privacy-banner-details">
            <div>
              <p>{counterId ? analyticsPrivacyNotice : privacyNotice}</p>
              <ul>
                {privacyLinks.map(({ href, label }) => <li key={href}><a href={href}>{label}</a></li>)}
              </ul>
            </div>
            {counterId && <p id="privacy-analytics-consent">{analyticsConsentText}</p>}
          </div>
        </div>
        <form method="post" action={action} className="ym-disable-submit"
          onSubmit={(event) => {
            if (inline) event.preventDefault();
            else event.currentTarget.action = formDestination();
          }}>
          {/* The SDK also observes submit-button clicks independently of form replay. */}
          <button type={inline ? "button" : "submit"} name="preference" value={acceptValue}
            aria-describedby={counterId ? "privacy-analytics-consent" : undefined}
            onClick={inline ? (event) => void savePreference(event.currentTarget.form, acceptValue) : undefined}>
            {counterId ? "Разрешить аналитику" : "Принять"}
          </button>
          <button type={inline ? "button" : "submit"} name="preference" value="declined"
            onClick={inline ? (event) => void savePreference(event.currentTarget.form, "declined") : undefined}>
            Только необходимые
          </button>
        </form>
        <a className="privacy-banner-close" href={"#" + privacySettingsLinkId} aria-label="Закрыть настройки">×</a>
      </aside>
    </>
  );
}
