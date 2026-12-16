import type { Metadata } from "next";

export type ShareImage = { src: string; width: number; height: number; alt: string };
export type SearchPage = { title: { absolute: string }; description: string; alternates: { canonical: string } };

export const complexName = "Загородный комплекс «Рублевка»";
export const complexAddress = {
  "@type": "PostalAddress",
  streetAddress: "ул. Турбаз, 5",
  addressLocality: "Краснослободск",
  addressRegion: "Волгоградская область",
  addressCountry: "RU",
};
export const complexAddressText = "Волгоградская область, Среднеахтубинский район, Краснослободск, ул. Турбаз, 5";
export const complexImage: ShareImage = {
  src: "/images/rublevka/woodland-path.jpg",
  alt: "Деревянная дорожка между домиками в дубовом лесу",
  width: 959,
  height: 640,
};

export const canonicalUrl = (path: string, origin: URL) => path === "/" ? origin.origin : new URL(path, origin).href;
export const complexRef = (origin: URL) => ({ "@type": "LodgingBusiness", "@id": new URL("/#complex", origin).href });
export const websiteRef = (origin: URL) => ({ "@type": "WebSite", "@id": new URL("/#website", origin).href });

export function publishedImage(image: ShareImage | undefined, origin: URL) {
  if (!image?.src.startsWith("/") || image.src.startsWith("//")) return undefined;
  const url = new URL(image.src, origin);
  if (url.origin !== origin.origin || !/^\/(?:images|art|cms-media|meropriyatiya\/(?:art|catalog|media|brand))\//u.test(url.pathname) ||
      !image.alt.trim() || !Number.isSafeInteger(image.width) || image.width <= 0 ||
      !Number.isSafeInteger(image.height) || image.height <= 0) return undefined;
  return { url: url.href, width: image.width, height: image.height, alt: image.alt };
}

export function sharingMetadata<T extends SearchPage>(
  page: T, origin: URL, image: ShareImage | undefined,
  options?: { publishedTime?: string; modifiedTime?: string },
) {
  const common = {
    title: page.title,
    description: page.description,
    url: canonicalUrl(page.alternates.canonical, origin),
    siteName: "Рублевка",
    locale: "ru_RU",
    images: [publishedImage(image, origin) ?? publishedImage(complexImage, origin)!],
  };
  const openGraph: NonNullable<Metadata["openGraph"]> = options
    ? { ...common, type: "article", ...options }
    : { ...common, type: "website" };
  return { ...page, openGraph };
}

export function webPage(origin: URL, path: string, type: string, name: string, description?: string) {
  const url = canonicalUrl(path, origin);
  return {
    "@type": type, "@id": new URL(path + "#webpage", origin).href,
    url, name, description, inLanguage: "ru-RU", isPartOf: websiteRef(origin), about: complexRef(origin),
  };
}

export function serializeGraph(nodes: readonly object[]) {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": nodes })
    .replace(/[<>&\u2028\u2029]/gu, (character) => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));
}
