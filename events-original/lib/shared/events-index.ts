export const eventsPath = "/meropriyatiya";
export const eventsIndexPath = eventsPath + "/api/internal/seo";

export function eventCanonicalPath(slug: string) {
  return eventsPath + "/event/" + encodeURIComponent(slug);
}
