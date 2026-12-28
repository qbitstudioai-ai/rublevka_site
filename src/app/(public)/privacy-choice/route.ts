import { NextResponse, type NextRequest } from "next/server";
import { BRAND_ICONS } from "../../../../events-original/lib/brand";
import { privacyLinks } from "../../../../events-original/lib/shared/privacy-links";
import { analyticsConsentText, analyticsPrivacyNotice, privacyNotice } from "../../../../events-original/lib/shared/privacy-preference";
import { isMetrikaCookie, metrikaCounterForHost, metrikaOrigin } from "../../../../events-original/lib/shared/metrika";
import {
  isPrivacyPreference,
  privacyChoicePath,
  privacyPreferenceCookie,
  privacyPreferenceLifetime,
} from "@/server/privacy-preference";

const headers = {
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-DNS-Prefetch-Control": "off",
  "X-Robots-Tag": "noindex",
};

const iconLinks = [
  ...BRAND_ICONS.icon.map((icon) => ({ ...icon, rel: "icon" })),
  { ...BRAND_ICONS.apple, rel: "apple-touch-icon" },
].map(({ rel, url, sizes, type }) =>
  `<link rel="${rel}" href="${url}" sizes="${sizes}" type="${type}">`,
).join("\n  ");

function returnPath(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next");
  if (!next?.startsWith("/") || !URL.canParse(next, request.nextUrl.origin)) return "/";

  const target = new URL(next, request.nextUrl.origin);
  if (
    target.origin !== request.nextUrl.origin ||
    target.pathname.startsWith("//") ||
    target.pathname.replace(/\/$/, "") === privacyChoicePath
  ) return "/";

  return target.pathname + target.search + target.hash;
}

function analyticsAvailable(request: NextRequest) {
  return !!metrikaCounterForHost(request.headers.get("host") ?? request.nextUrl.host);
}

export function GET(request: NextRequest) {
  const analytics = analyticsAvailable(request);
  if (request.headers.get("accept") === "application/json") {
    return NextResponse.json({
      analyticsAccepted: analytics && request.cookies.get(privacyPreferenceCookie)?.value === "accepted-analytics",
    }, { headers });
  }
  return new NextResponse(`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Настройки конфиденциальности — Рублевка</title>
  ${iconLinks}
  <style>
    :root {
      --ground: #301a13;
      --paper: #f3d9aa;
      --ink: #472014;
      --accent: #781b12;
      --gold: #efc57e;
      --type: Georgia, serif;
      --space: 1rem;
      --radius: 1rem;
      --tap: 2.75rem;
    }
    * { box-sizing: border-box; }
    body {
      min-height: 100vh;
      min-height: 100dvh;
      margin: 0;
      display: grid;
      place-items: center;
      padding: var(--space);
      color: var(--ink);
      background: var(--ground);
      font: 1rem/1.5 var(--type);
    }
    main {
      width: min(100%, 34rem);
      background: var(--paper) padding-box;
      border: var(--space) solid transparent;
      border-image: url("/art/book/leaves/reading.webp") 51 72 61 fill / 1 stretch;
      min-width: 0;
      overflow-wrap: anywhere;
      padding: clamp(var(--space), 5vw, calc(2 * var(--space)));
    }
    h1 { margin-top: 0; font-size: clamp(1.6rem, 5vw, 2rem); line-height: 1.15; }
    nav { display: grid; justify-items: start; gap: calc(var(--space) / 2); margin-block: var(--space); }
    a { color: var(--accent); }
    form { display: flex; flex-wrap: wrap; gap: calc(var(--space) / 2); }
    form p { flex-basis: 100%; margin: 0; }
    button {
      min-height: var(--tap);
      border: 1px solid var(--accent);
      border-radius: var(--radius);
      background: var(--accent);
      color: var(--paper);
      padding: calc(var(--space) / 2) var(--space);
      font: inherit;
      cursor: pointer;
    }
    :focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
  </style>
</head>
<body>
  <main>
    <h1>Настройки конфиденциальности</h1>
    <p>${analytics ? analyticsPrivacyNotice : privacyNotice}</p>
    <nav aria-label="Документы">
      ${privacyLinks.map(({ href, label }) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${label} (в новой вкладке)</a>`).join("\n      ")}
    </nav>
    <form method="post">
      ${analytics ? `<p id="privacy-analytics-consent">${analyticsConsentText}</p>` : ""}
      <button name="preference" value="${analytics ? "accepted-analytics" : "accepted"}"${analytics ? ' aria-describedby="privacy-analytics-consent"' : ""}>${analytics ? "Разрешить аналитику" : "Принять"}</button>
      <button name="preference" value="declined">Только необходимые</button>
    </form>
  </main>
</body>
</html>`, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

export async function POST(request: NextRequest) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    return new NextResponse(null, { status: 403, headers });
  }

  const data = await request.formData().catch(() => null);
  const preference = data?.get("preference");
  if (!isPrivacyPreference(preference) || (preference === "accepted-analytics" && !analyticsAvailable(request))) {
    return new NextResponse(null, { status: 400, headers });
  }
  const origin = request.headers.get("origin");
  if (preference === "accepted-analytics" && (fetchSite === "same-site" ||
      (origin && origin !== metrikaOrigin && !(origin === "null" && fetchSite === "same-origin")))) {
    return new NextResponse(null, { status: 403, headers });
  }

  const response = request.headers.get("accept") === "application/json" ? new NextResponse(null, {
    status: 204,
    headers,
  }) : new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: returnPath(request) },
  });
  response.cookies.set(privacyPreferenceCookie, preference, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: privacyPreferenceLifetime,
  });
  if (preference === "declined" && analyticsAvailable(request)) {
    for (const { name } of request.cookies.getAll()) {
      if (!isMetrikaCookie(name)) continue;
      const expired = name + "=; Max-Age=0; Path=/; Secure; SameSite=Lax";
      response.headers.append("Set-Cookie", expired);
      response.headers.append("Set-Cookie", expired + "; Domain=rublevka34.com");
    }
  }
  return response;
}
