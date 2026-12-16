import Link from "next/link";
import { guestRulesHref, guestRulesTitle, hasGuestRules } from "@/content/guest-rules";
import { rulesSearchFallback } from "@/content/search-fallbacks";
import { miniAppHref } from "@/content/miniapp";
import type { SiteData } from "@/server/cms/model";
import { contactLinks } from "@/server/cms/public";
import { getSiteUrl, isIndexingEnabled } from "@/server/site-url";
import { JsonLd } from "../../../events-original/components/JsonLd";
import { webPage } from "../../../events-original/lib/shared/published-metadata";
import { GuideFooter, GuideHeader } from "./guide-page";

export const guestRulesDescription = rulesSearchFallback.description;

export function GuestRulesPage({ contacts, mini = false }: { contacts: SiteData["contacts"]; mini?: boolean }) {
  const { visitingTerms, stayRules, checkIn, checkOut } = contacts.guestInformation ?? {};

  return (
    <div className={mini ? "guest-guide guest-rules-page" : "guest-guide guest-rules-page storybook"}>
      <a href="#guest-content" className="guide-skip">К содержанию</a>
      {!mini && <GuideHeader />}
      <main id="guest-content" className="legal-page">
        <article className="legal-document">
          <Link className="guest-rules-link" href={mini ? miniAppHref("/kontakty") : "/kontakty"}>
            ← К контактам
          </Link>
          <h1>{guestRulesTitle}</h1>
          {(checkIn || checkOut) && (
            <dl className="guide-facts">
              {checkIn && <div><dt>Заезд</dt><dd>{checkIn}</dd></div>}
              {checkOut && <div><dt>Выезд</dt><dd>{checkOut}</dd></div>}
            </dl>
          )}
          {visitingTerms && (
            <details>
              <summary><h2>Правила посещения</h2></summary>
              <p className="guest-rules-text">{visitingTerms}</p>
            </details>
          )}
          {stayRules && (
            <details>
              <summary><h2>Правила проживания</h2></summary>
              <p className="guest-rules-text">{stayRules}</p>
            </details>
          )}
        </article>
      </main>
      {!mini && <GuideFooter contact={contactLinks(contacts)} />}
      {!mini && isIndexingEnabled && contacts.rulesSeo?.indexable !== false && hasGuestRules(contacts.guestInformation) &&
        <JsonLd nodes={[webPage(getSiteUrl(), guestRulesHref, "WebPage", guestRulesTitle, guestRulesDescription)]} />}
    </div>
  );
}
