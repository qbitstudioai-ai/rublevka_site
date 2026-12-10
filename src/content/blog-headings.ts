import { hyphenateSync } from "hyphen/ru";

export function formattedBlogHeading(title: string) {
  return hyphenateSync(title);
}
