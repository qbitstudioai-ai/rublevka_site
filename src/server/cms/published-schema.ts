import { cache } from "react";
import { BRAND_LOGO } from "../../../events-original/lib/brand";
import {
  complexAddress, complexAddressText, complexImage, complexName, complexRef, websiteRef,
  publishedImage, type ShareImage,
} from "../../../events-original/lib/shared/published-metadata";
import { getSiteUrl } from "@/server/site-url";
import { publicContent } from "./public";

export function schemaImages(images: readonly (ShareImage | undefined)[]) {
  const origin = getSiteUrl();
  return [...new Set(images.flatMap((image) => {
    const resolved = publishedImage(image, origin);
    return resolved ? [resolved.url] : [];
  }))];
}

export const siteEntities = cache(async () => {
  const origin = getSiteUrl();
  const [book, contacts] = await Promise.all([publicContent("book"), publicContent("contacts")]);
  const { address, phone, email, latitude, longitude, socials } = contacts;
  return [{
    ...complexRef(origin),
    name: complexName, url: origin.origin,
    logo: new URL(BRAND_LOGO.src, origin).href,
    image: schemaImages([complexImage]),
    description: book.description,
    telephone: phone, email,
    address: address.trim() === complexAddressText ? complexAddress
      : { "@type": "PostalAddress", streetAddress: address },
    geo: Number.isFinite(latitude) && Number.isFinite(longitude)
      ? { "@type": "GeoCoordinates", latitude, longitude } : undefined,
    sameAs: socials.length ? [...new Set(socials.map(({ url }) => url))] : undefined,
  }, {
    ...websiteRef(origin), url: origin.origin, name: "Рублевка",
    inLanguage: "ru-RU", publisher: complexRef(origin),
  }];
});
