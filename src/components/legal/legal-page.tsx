import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GuideFooter, GuideHeader } from "@/components/guide/guide-page";
import { getSiteUrl } from "@/server/site-url";

type LegalDocument = {
  href: string;
  label: string;
  description: string;
};

export function legalMetadata({ href, label, description }: LegalDocument): Metadata {
  return { title: label, description, alternates: { canonical: href }, robots: { index: false, follow: true } };
}

export function LegalPage({ document, children, mini = false }: { document: LegalDocument; children: ReactNode; mini?: boolean }) {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: document.label,
    description: document.description,
    url: new URL(document.href, getSiteUrl()).href,
    inLanguage: "ru",
  };

  return (
    <div className={mini ? "guest-guide" : "guest-guide storybook"}>
      <a href="#legal-content" className="guide-skip">К содержанию</a>
      {!mini && <GuideHeader />}
      <main id="legal-content" className="legal-page">
        <article className="legal-document">
          <h1>{document.label}</h1>
          {children}
        </article>
      </main>
      {!mini && <GuideFooter />}
      {!mini && <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />}
    </div>
  );
}
