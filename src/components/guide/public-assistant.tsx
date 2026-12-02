"use client";

import { usePathname } from "next/navigation";
import { miniAppPath } from "@/content/miniapp";
import { GuestAssistant } from "../../../events-original/components/GuestAssistant";

export function PublicAssistant() {
  const path = usePathname();
  return path === miniAppPath || path.startsWith(miniAppPath + "/") ? null : <GuestAssistant />;
}
