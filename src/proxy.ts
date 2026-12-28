import { NextResponse, type NextRequest } from "next/server";
import { privacyLinks } from "../events-original/lib/shared/privacy-links";
import {
  isPrivacyPreference,
  privacyChoicePath,
  privacyPreferenceCookie,
} from "./server/privacy-preference";
import { miniAppPath } from "./content/miniapp";
import { forwardedSeasonHeader } from "../events-original/lib/shared/season";
import { privacyReturnHeader } from "../events-original/lib/shared/privacy-preference";
import { blockedRobotsHeader } from "../events-original/lib/shared/site-indexing";
import {
  isMetrikaPath, metrikaCounterForHost, metrikaCounterHeader, metrikaUtmHeader, readMetrikaUtmValues,
} from "../events-original/lib/shared/metrika";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/meropriyatiya/api/internal" || pathname.startsWith("/meropriyatiya/api/internal/"))
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });

  // A Mini App user can open the private PDF in a separate browser without its cookies.
  if (/^\/meropriyatiya\/ticket\/[a-f0-9]{48}\/pdf$/.test(pathname)) return NextResponse.next();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(metrikaCounterHeader);
  requestHeaders.delete(metrikaUtmHeader);
  requestHeaders.set(privacyReturnHeader, pathname + search);

  if (pathname === miniAppPath || pathname.startsWith(miniAppPath + "/")) {
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Content-Security-Policy", [
      `script-src 'self' 'unsafe-inline' https://telegram.org${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "object-src 'none'", "base-uri 'self'", "frame-ancestors 'self' https://web.telegram.org",
    ].join("; "));
    return response;
  }

  const hasPreference = isPrivacyPreference(request.cookies.get(privacyPreferenceCookie)?.value);
  const isLegalPage = privacyLinks.some(({ href }) => href === pathname);
  if (!hasPreference && !isLegalPage && request.method !== "GET" && request.method !== "HEAD") {
    // Mounted event registration uses a public-page Server Action.
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (!hasPreference && /^\/meropriyatiya\/(?:ticket|payment)(?:\/|$)/.test(pathname)) {
    const destination = new URL(privacyChoicePath, request.url);
    destination.searchParams.set("next", pathname + search);
    const response = NextResponse.redirect(destination, 307);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", blockedRobotsHeader);
    return response;
  }

  const isEventsPage = pathname === "/meropriyatiya" || pathname.startsWith("/meropriyatiya/");
  if (isEventsPage) {
    const { getCurrentSeason } = await import("./server/cms/season");
    const { mode, season } = await getCurrentSeason();
    requestHeaders.set(forwardedSeasonHeader, `${mode}:${season}`);
  }

  const counterId = metrikaCounterForHost(request.headers.get("host") ?? request.nextUrl.host);
  const documentInFrame = ["iframe", "frame"].includes(request.headers.get("sec-fetch-dest") ?? "");
  if (counterId && !documentInFrame) {
    requestHeaders.set(metrikaCounterHeader, String(counterId));
    requestHeaders.set(metrikaUtmHeader, JSON.stringify(readMetrikaUtmValues(process.env.METRIKA_UTM_VALUES)));
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Cache-Control", "private, no-store");
  if (counterId && isMetrikaPath(pathname, "")) response.headers.set("Referrer-Policy", "no-referrer");
  if (!hasPreference && isLegalPage) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-DNS-Prefetch-Control", "off");
    response.headers.set("Content-Security-Policy", [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "frame-src 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; "));
  }
  return response;
}

export const config = {
  matcher: [
    "/meropriyatiya/api/internal/:path*",
    "/((?!admin(?:/|$)|api(?:/|$)|_next(?:/|$)|art(?:/|$)|images(?:/|$)|cms-media(?:/|$)|privacy-choice(?:/|$)|meropriyatiya/(?:admin|api|_next|media|art|brand|catalog|fonts|mock|parchment)(?:/|$)|.*\\.[^/]+$).*)",
  ],
};
