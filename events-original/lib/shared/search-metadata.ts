export type SearchOverrides = { title?: string; description?: string; indexable?: boolean };

const brand = "Рублевка";
const brandWord = /(?<![\p{L}\p{N}])рубл[её]вк(?:а|и|е|у|ой|ою)(?![\p{L}\p{N}])/giu;
const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  laquo: "«", raquo: "»", mdash: "—", ndash: "–", hellip: "…",
};

function plain(value = "") {
  return value
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (original, entity: string) => {
      if (!entity.startsWith("#")) {
        const name = entity.toLowerCase();
        return Object.hasOwn(entities, name) ? entities[name] : original;
      }
      const codePoint = entity.toLowerCase().startsWith("#x")
        ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : " ";
    })
    .replace(/<!--[^]*?-->|<(script|style)\b[^>]*>[^]*?<\/\1\s*>|<\/?[a-z][^>]*>/giu, " ")
    .replace(/[\s\u0000-\u001f]+/gu, " ").trim();
}

function shorten(value: string) {
  if ([...value].length <= 160) return value;
  const words = value.match(/\S+/gu) ?? [];
  let description = "";
  for (const word of words) {
    const next = description ? description + " " + word : word;
    if ([...next].length > 159) break;
    description = next;
  }
  return description ? description.replace(/[,;:–—-]+$/u, "") + "…" : "";
}

export function searchMetadata(overrides: SearchOverrides | undefined, fallback: { title: string; description?: string }) {
  const title = plain(overrides?.title) || plain(fallback.title) || brand;
  const pieces = title.split(/\s+[—–-]\s+/u);
  const standaloneBrand = /^[«“"']?рубл[её]вка[»”"']?$/iu;
  const brandedPhrase = pieces.some((piece) => !standaloneBrand.test(piece) && piece.search(brandWord) !== -1);
  const distinct = pieces.filter((piece, index) =>
    !standaloneBrand.test(piece) || (!brandedPhrase && index === pieces.findIndex((entry) => standaloneBrand.test(entry))));
  const normalizeBrand = (value: string) => value.replace(brandWord, (word) =>
    "Рублевк" + word.toLowerCase().slice("рублевк".length));
  const normalizedTitle = normalizeBrand(distinct.join(" — "));
  return {
    title: normalizedTitle.search(brandWord) === -1 ? normalizedTitle + " — " + brand : normalizedTitle,
    description: normalizeBrand(shorten(plain(overrides?.description)) || shorten(plain(fallback.description))
      || shorten(plain(fallback.title)) || "Загородный комплекс «Рублевка»."),
  };
}
