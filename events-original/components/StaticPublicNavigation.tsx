import { bookingLink, homeLink, navigationItems } from "../lib/shared/public-navigation";

export function StaticPublicNavigation() {
  const links = navigationItems.flatMap((item): ReadonlyArray<{ href: string; label: string }> =>
    "links" in item ? item.links : [item]);

  return (
    <noscript>
      <details className="public-nav-static">
        <summary>Разделы комплекса</summary>
        <nav aria-label="Разделы комплекса">
          {[homeLink, ...links, bookingLink].map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </details>
    </noscript>
  );
}
