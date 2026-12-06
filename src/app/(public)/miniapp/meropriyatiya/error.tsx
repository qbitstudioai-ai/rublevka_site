"use client";

import Link from "next/link";
import { miniAppEventsPath } from "@/content/miniapp";

export default function MiniAppEventsError({ retry }: { retry: () => void }) {
  return (
    <main className="mini-content">
      <h1>Страница временно недоступна</h1>
      <button className="mini-primary" onClick={retry}>Повторить</button>
      <Link href={miniAppEventsPath} scroll={false}>Вернуться в афишу</Link>
    </main>
  );
}
