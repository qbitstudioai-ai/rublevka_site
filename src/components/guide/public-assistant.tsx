"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { getGuideBanner } from "@/content/guide-banner";
import { miniAppPath } from "@/content/miniapp";
import { GuestAssistant } from "../../../events-original/components/GuestAssistant";

const compactBookQuery = "(max-width: 760px)";

function subscribeToBookWidth(onChange: () => void) {
  const media = window.matchMedia(compactBookQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function PublicAssistant() {
  const path = usePathname();
  const compact = useSyncExternalStore(
    subscribeToBookWidth,
    () => window.matchMedia(compactBookQuery).matches,
    () => true,
  );
  if (path === miniAppPath || path.startsWith(miniAppPath + "/")) return null;

  const compactCover = path === "/" && compact;
  return <GuestAssistant defaultOpen={!compactCover && !getGuideBanner(path.slice(1))} />;
}
