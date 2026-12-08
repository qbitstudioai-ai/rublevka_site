import type { SectionId } from "./sections";

export const guideBannerLimits = { heading: 28, subtitle: 56 } as const;

type Banner = { heading: string; subtitle: string };

const defaults: Partial<Record<string, Banner>> = {
  besedki: { heading: "Беседки среди дубов", subtitle: "Уютные встречи на лоне природы" },
  "banketnye-zaly": { heading: "Банкетные залы", subtitle: "Пространство для особенных событий" },
  banya: { heading: "Банный комплекс", subtitle: "Тепло, отдых и гармония с природой" },
  uslugi: { heading: "Отдых на Рублевке", subtitle: "Маленькие радости большого путешествия" },
  kontakty: { heading: "Дорога на Рублевку", subtitle: "Мы всегда рады вашей встрече с нашим сказочным миром" },
} satisfies Partial<Record<SectionId, Banner>>;

export function getGuideBanner(section: string, overrides?: Partial<Banner>): Banner | undefined {
  const banner = Object.hasOwn(defaults, section) ? defaults[section] : undefined;
  if (!banner) return undefined;
  return {
    heading: overrides?.heading || banner.heading,
    subtitle: overrides?.subtitle || banner.subtitle,
  };
}

export function getGuideDescription(banner: Banner, heading: string, intro: string, body?: string) {
  const normalize = (text: string) => text.toLowerCase().replace(/[\p{P}\s]+/gu, " ").trim();
  const bannerText = [banner.heading, banner.subtitle, `${banner.heading} ${banner.subtitle}`];
  return {
    heading: bannerText.some((text) => normalize(text) === normalize(heading)) ? undefined : heading,
    paragraphs: [...new Set([intro, body])].filter((text) => text && text !== banner.subtitle),
  };
}
