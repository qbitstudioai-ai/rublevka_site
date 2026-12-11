import { bookingLink, navigationItems } from "../../events-original/lib/shared/public-navigation";

export { bookingLink, homeLink, navigationItems, navigationCurrent } from "../../events-original/lib/shared/public-navigation";

export const bookingHref = bookingLink.href;
export const publicNavigation = navigationItems.flatMap<{ label: string; href: string }>(
  (item) => "links" in item ? item.links : [item],
);
