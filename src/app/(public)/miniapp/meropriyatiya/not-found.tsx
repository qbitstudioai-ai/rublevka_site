import Link from "next/link";
import { miniAppEventsPath } from "@/content/miniapp";

export default function MiniAppEventNotFound() {
  return (
    <main className="mini-content">
      <h1>Страница недоступна</h1>
      <Link className="mini-primary" href={miniAppEventsPath}>Вернуться в афишу</Link>
    </main>
  );
}
