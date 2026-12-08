"use client";

import { usePathname } from "next/navigation";
import { getGuideBanner } from "@/content/guide-banner";
import { miniAppPath } from "@/content/miniapp";
import { GuestAssistant } from "../../../events-original/components/GuestAssistant";

export function PublicAssistant() {
  const path = usePathname();
  return path === miniAppPath || path.startsWith(miniAppPath + "/") ? null
    : <GuestAssistant defaultOpen={!getGuideBanner(path.slice(1))} />;
}
