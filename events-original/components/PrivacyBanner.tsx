"use client";

import { privacyLinks } from "../lib/shared/privacy-links";
import { privacyChoicePath, privacyNotice, privacySettingsId, privacySettingsLinkId } from "../lib/shared/privacy-preference";
import "./privacy-banner.css";

export function PrivacyBanner({ pending, returnTo }: { pending: boolean; returnTo: string }) {
  const action = privacyChoicePath + "?next=" + encodeURIComponent(returnTo);

  return (
    <aside id={privacySettingsId} className="privacy-banner" data-pending={pending}
      aria-labelledby="privacy-banner-title" tabIndex={-1}>
      <div>
        <h2 id="privacy-banner-title">Настройки конфиденциальности</h2>
        <p>{privacyNotice}</p>
        <ul>
          {privacyLinks.map(({ href, label }) => <li key={href}><a href={href}>{label}</a></li>)}
        </ul>
      </div>
      <form method="post" action={action} onSubmit={(event) => {
        const { pathname, search, hash } = location;
        const fragment = hash === "#" + privacySettingsId ? "" : hash;
        event.currentTarget.action = privacyChoicePath + "?next=" + encodeURIComponent(pathname + search + fragment);
      }}>
        <button name="preference" value="accepted">Принять</button>
        <button name="preference" value="declined">Только необходимые</button>
      </form>
      <a className="privacy-banner-close" href={"#" + privacySettingsLinkId} aria-label="Закрыть настройки">×</a>
    </aside>
  );
}
