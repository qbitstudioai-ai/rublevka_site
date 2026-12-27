import { createHash } from "node:crypto";
import { z } from "zod";
import { accommodationHref } from "@/content/stay-request";
import { extraServicePrice, extraServicesCategoryHref, extraServicesDescription, extraServicesKey, extraServicesPath, extraServicesTitle } from "@/content/extra-services";
import { getSiteUrl } from "../site-url";
import { cmsEnabled, publishedSite, contactLinks } from "../cms/public";
import { isPublishedAccommodation, type SiteData } from "../cms/model";
import { isPublishedExtraServicesCategory } from "../cms/extra-services";
import { siteDefaults } from "../cms/defaults";
import { readPublishedSite } from "../cms/store";
import { ApiError } from "./security";
import { objectId } from "./booking";

export const serviceId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/);
const guideServiceSections = ["banya", "besedki", "banketnye-zaly", "uslugi"] as const;
export const serviceSections = [...guideServiceSections, extraServicesKey] as const;

export function siteLink(path: string) { return new URL(path, getSiteUrl()).href; }
function picture(site: SiteData, id?: string) {
  const image = site.media.items.find((asset) => asset.id === id);
  return image ? siteLink(image.src) : null;
}

export function accommodations(site: SiteData) {
  return site.prozhivanie.items.filter(isPublishedAccommodation).map((item) => {
    const lodging = item.lodging;
    const standardCapacity = lodging?.standardCapacity ?? null;
    return {
      id: item.id, title: item.name, category: item.room ?? null, description: item.description || item.publicDescription || "",
      capacity: standardCapacity,
      standardCapacity, maximumCapacity: lodging?.maximumCapacity ?? null,
      extraBeds: lodging?.extraBeds ?? null, extraBedPriceRub: lodging?.extraBedPriceRub ?? null,
      unitCount: lodging?.unitCount ?? null,
      adults: lodging?.adults ?? null, children: lodging?.children ?? null,
      bedrooms: lodging?.bedrooms ?? null, beds: lodging?.beds ?? null,
      amenities: lodging?.amenities ?? null, restrictions: lodging?.restrictions ?? null,
      providerCategoryId: null, mapObjectId: null, features: item.detail || null,
      photos: [picture(site, item.photo)].filter((url): url is string => url !== null),
      url: siteLink(item.room ? accommodationHref(item.room) : "/prozhivanie"),
      enquiryUrl: item.room ? siteLink("/bronirovanie?room=" + item.room) : siteLink("/bronirovanie"),
    };
  });
}
export function services(site: SiteData) {
  const catalog = guideServiceSections.flatMap((section) => {
    const page = site[section];
    const url = siteLink("/" + section);
    const items = page.items.filter((item) => item.visible).map((item) => ({
      id: section + "-" + item.id, section, title: item.name, description: item.description,
      details: item.detail || null, photo: picture(site, item.photo), url,
    }));
    return [{ id: section as string, section, title: page.heading, description: page.intro,
      details: page.body || null, photo: picture(site, page.photo), url }, ...items];
  });
  const restaurant = site.contacts.guestInformation?.restaurant;
  if (restaurant) catalog.push({
    id: "restaurant", section: "uslugi", title: "Ресторан", description: restaurant,
    details: null, photo: null, url: siteLink("/uslugi"),
  });
  const extra = site[extraServicesKey];
  return [
    ...catalog,
    {
      id: extraServicesKey, section: extraServicesKey as typeof extraServicesKey, title: extraServicesTitle,
      description: extraServicesDescription, details: null, photo: picture(site, extra.photo),
      url: siteLink(extraServicesPath), assistantKnowledge: extra.assistantKnowledge || null,
    },
    ...extra.categories.filter(isPublishedExtraServicesCategory).flatMap((category) =>
      category.services.filter((service) => service.visible).map((service) => ({
        // Service IDs are unique within each category. Hash the pair to fit the existing API ID format.
        id: extraServicesKey + "-" + createHash("sha256").update(category.id + "/" + service.id).digest("hex"),
        section: extraServicesKey as typeof extraServicesKey, title: service.name, description: service.description,
        details: `${extraServicePrice(service.price)} · ${service.priceNote}`, photo: picture(site, service.gallery[0] || category.photo),
        url: siteLink(extraServicesCategoryHref(category.id)), categoryTitle: category.name,
        priceRub: Number(service.price.replace(",", ".")), priceNote: service.priceNote,
        assistantKnowledge: service.assistantKnowledge || null,
      })),
    ),
  ];
}

export const pageQuery = {
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
};
const eventQuery = z.strictObject({ ...pageQuery, q: z.string().trim().min(1).max(120).optional(),
  from: z.iso.date().optional(), to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to);
type EventResult = ReturnType<typeof import("../../../events-original/lib/server/assistant-events").assistantEvents>;

function eventLinks<T extends { url: string; photo: string | null }>(item: T) {
  return { ...item, url: siteLink(item.url), photo: item.photo ? siteLink(item.photo) : null };
}
export function envelope<T>(source: string, data: T) {
  return { source, retrievedAt: new Date().toISOString(), data };
}

export async function events(id?: string, query = new URLSearchParams()) {
  const key = process.env.ASSISTANT_EVENTS_KEY;
  if (!key) throw new ApiError(503, "events_unavailable");
  const url = new URL("/meropriyatiya/api/internal/assistant/events", process.env.EVENTS_ORIGINAL_ORIGIN ?? "http://127.0.0.1:3271");
  if (id) url.searchParams.set("id", objectId.parse(id));
  else {
    const filters = eventQuery.parse(Object.fromEntries(query));
    for (const [name, value] of Object.entries(filters))
      if (value !== undefined) url.searchParams.set(name, String(value));
  }
  const response = await fetch(url, { headers: { Authorization: "Bearer " + key },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500) }).catch(() => null);
  if (!response?.ok) throw new ApiError(503, "events_unavailable");
  const result = await response.json() as EventResult;
  if (result.item) {
    const item = result.item;
    return { item: {
      ...eventLinks(item),
      assistantKnowledge: item.assistantKnowledge || null,
      registrationUrl: item.registrationUrl ? siteLink(item.registrationUrl) : null,
      activities: item.activities.map((activity) => ({
        ...activity,
        image: activity.image ? { ...activity.image, src: siteLink(activity.image.src) } : null,
        gallery: activity.gallery.map((image) => ({ ...image, src: siteLink(image.src) })),
      })),
    } };
  }
  if (id || !result.items) throw new ApiError(404, "not_found");
  return { items: result.items.map(eventLinks), total: result.total, limit: result.limit, offset: result.offset };
}

export async function knowledge(resource: string, id: string | undefined, query: URLSearchParams) {
  if (resource === "events") return envelope("events-original/sqlite", await events(id, query));
  if (!["complex", "faq", "accommodations", "services"].includes(resource) ||
      (id && (resource === "faq" || resource === "complex"))) throw new ApiError(404, "not_found");
  const published = cmsEnabled();
  const knowledgeKey = resource === "complex" || (resource === "services" && id === "restaurant") ? "contacts"
    : resource === "accommodations" && id ? "prozhivanie"
      : resource === "services" && id ? serviceSections.find((section) => id === section || id.startsWith(section + "-"))
        : undefined;
  const site = published ? await readPublishedSite(knowledgeKey) : siteDefaults;
  const source = published ? "cms/published" : "site/defaults";
  const info = site.contacts.guestInformation;
  if (resource === "complex") return envelope(source, {
    name: "Загородный комплекс «Рублевка»", description: (info?.description ?? site.book.description) || null,
    address: site.contacts.address, location: site.contacts.location,
    contacts: { phone: site.contacts.phone, email: site.contacts.email, url: siteLink("/kontakty") },
    visitingTerms: info?.visitingTerms || null, stayRules: info?.stayRules || null,
    checkIn: info?.checkIn || null, checkOut: info?.checkOut || null, url: siteLink("/"),
    assistantKnowledge: info?.assistantKnowledge || null,
  });
  if (resource === "faq") {
    const items = info?.faq ?? [];
    return envelope(source, { items, status: items.length ? "published" : "unpublished" });
  }
  const items = resource === "accommodations" ? accommodations(site) : services(site);
  if (id) {
    const item = items.find((item) => item.id === (resource === "services" ? serviceId : objectId).parse(id));
    if (!item) throw new ApiError(404, "not_found");
    if ("section" in item) {
      if (item.section === extraServicesKey) return envelope(source, item);
      const guide = site[item.section];
      const note = item.id === "restaurant" ? info?.restaurantAssistantKnowledge
        : item.id === item.section ? guide.assistantKnowledge
          : guide.items.find((entry) => item.id === item.section + "-" + entry.id)?.assistantKnowledge;
      return envelope(source, { ...item, assistantKnowledge: note || null });
    }
    const note = site.prozhivanie.items.find((entry) => entry.id === item.id)?.assistantKnowledge;
    return envelope(source, { ...item, assistantKnowledge: note || null });
  }
  const filters = z.strictObject({
    ...pageQuery, q: z.string().trim().min(1).max(120).optional(),
    ...(resource === "accommodations" ? {
      category: objectId.optional(), capacity: z.coerce.number().int().min(1).max(100).optional(),
      bedrooms: z.coerce.number().int().min(1).max(100).optional(),
    } : { section: z.enum(serviceSections).optional() }),
  }).parse(Object.fromEntries(query));
  const search = filters.q?.toLocaleLowerCase("ru");
  const filtered = items.filter((item) =>
    (!search || item.title.toLocaleLowerCase("ru").includes(search) ||
      ("categoryTitle" in item && item.categoryTitle?.toLocaleLowerCase("ru").includes(search))) &&
    (!("category" in filters) || !filters.category || ("category" in item && item.category === filters.category)) &&
    (!("capacity" in filters) || !filters.capacity ||
      ("maximumCapacity" in item && (item.maximumCapacity ?? item.standardCapacity ?? 0) >= filters.capacity)) &&
    (!("bedrooms" in filters) || !filters.bedrooms || ("bedrooms" in item && (item.bedrooms ?? 0) >= filters.bedrooms)) &&
    (!("section" in filters) || !filters.section || ("section" in item && item.section === filters.section)));
  return envelope(source, {
    items: filtered.slice(filters.offset, filters.offset + filters.limit)
      .map(({ id, title, url, ...item }) => ({ id, title, url,
        ...("capacity" in item ? {
          category: item.category, capacity: item.capacity, photos: item.photos,
          standardCapacity: item.standardCapacity, maximumCapacity: item.maximumCapacity,
          extraBeds: item.extraBeds, extraBedPriceRub: item.extraBedPriceRub, unitCount: item.unitCount,
        }
          : { section: item.section, photo: item.photo }),
      })),
    total: filtered.length, limit: filters.limit, offset: filters.offset,
  });
}

export async function administrator() {
  const { phone, tel } = contactLinks((await publishedSite()).contacts);
  return { title: phone, url: tel };
}
