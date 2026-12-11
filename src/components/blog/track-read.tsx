"use client";

import { useEffect } from "react";
import { registerBlogRead } from "@/app/(public)/blog/read-action";

const readDelayMs = 5000;

export function TrackBlogRead({ slug }: { slug: string }) {
  useEffect(() => {
    let timer: number;
    const cancel = () => window.clearTimeout(timer);
    const start = () => {
      cancel();
      const visitId = crypto.randomUUID();
      timer = window.setTimeout(() => {
        void registerBlogRead(slug, visitId).catch(() => {});
      }, readDelayMs);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) start();
    };

    start();
    window.addEventListener("pagehide", cancel);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancel();
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [slug]);

  return null;
}
