"use client";

import type { ReactNode } from "react";
import { Link, useEffect, useId, usePathname, useRef, useState } from "@/components/public-navigation-runtime";

import { bookingLink, homeLink, navigationCurrent, navigationItems } from "../lib/shared/public-navigation";
import { StaticPublicNavigation } from "./StaticPublicNavigation";

export function PublicNavigation({
  mounted = false,
  book = false,
  onNavigate,
}: {
  mounted?: boolean;
  book?: boolean;
  onNavigate?: () => void;
}) {
  const route = usePathname() ?? "";
  const pathname = mounted ? "/meropriyatiya" + (route === "/" ? "" : route) : route;
  const menuId = useId();
  const infrastructureId = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const infrastructure = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [disclosure, setDisclosure] = useState<"hover" | "pressed">();

  const close = () => {
    setMenuOpen(false);
    setDisclosure(undefined);
  };

  useEffect(() => {
    if (!menuOpen && !disclosure) return;
    function onOutside(event: PointerEvent) {
      if (root.current?.contains(event.target as Node)) return;
      setDisclosure(undefined);
      setMenuOpen(false);
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      if (disclosure) {
        setDisclosure(undefined);
        if (disclosure === "pressed" || root.current?.contains(document.activeElement)) {
          infrastructure.current?.focus();
        }
      } else {
        setMenuOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [menuOpen, disclosure]);

  function renderLink({ href, label }: { href: string; label: string }, className?: string) {
    const props = {
      href,
      className,
      "aria-current": navigationCurrent(pathname, href),
      onClick() {
        close();
        onNavigate?.();
      },
    };
    // In the mounted app all of these are root-relative public URLs.
    // The events route also uses a document navigation to cross the app boundary.
    if (mounted || href === "/meropriyatiya") {
      return <a key={href} {...props}>{label}</a>;
    }
    return <Link key={href} {...props} prefetch={href === "/karta" ? false : undefined}>{label}</Link>;
  }

  const items = navigationItems.map((item) => {
    if ("href" in item) return renderLink(item);
    return (
      <div
        key={item.label}
        className="public-nav-group"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") {
            setDisclosure((current) => current ?? "hover");
          }
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) {
            setDisclosure((current) => current === "hover" ? undefined : current);
          }
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDisclosure(undefined);
        }}
      >
        <button
          ref={infrastructure}
          type="button"
          className="public-nav-disclosure"
          aria-expanded={Boolean(disclosure)}
          aria-controls={infrastructureId}
          data-current={item.links.some(({ href }) => navigationCurrent(pathname, href))}
          onClick={() => setDisclosure((current) => current === "pressed" ? undefined : "pressed")}
        >
          {item.label}
          <span className="public-nav-chevron" aria-hidden="true" />
        </button>
        <div id={infrastructureId} className="public-nav-submenu" hidden={!disclosure}>
          {item.links.map((link) => renderLink(link))}
        </div>
      </div>
    );
  });

  function navigation(children: ReactNode) {
    return <nav id={menuId} className="public-nav-links" aria-label="Разделы комплекса">{children}</nav>;
  }

  const content = (
    <div
      ref={root}
      className={book ? "book-sections public-nav-book" : "guide-bar-inner"}
      data-menu-open={menuOpen}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {book ? navigation(<>{renderLink(homeLink)}{items}{renderLink(bookingLink)}</>) : (
        <>
          {renderLink(homeLink, "guide-brand")}
          <button
            ref={toggle}
            type="button"
            className="public-nav-toggle"
            aria-label="Меню"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => menuOpen ? close() : setMenuOpen(true)}
          >
            <span className="guide-menu-icon" aria-hidden="true" />
          </button>
          {navigation(items)}
          {renderLink(bookingLink, "guide-date")}
        </>
      )}
    </div>
  );

  return book ? content : <header className="guide-bar">{content}<StaticPublicNavigation /></header>;
}
