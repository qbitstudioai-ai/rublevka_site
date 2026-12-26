import { headers } from "next/headers";

export async function sameOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(origin);
    return (
      ["https:", "http:"].includes(url.protocol) && url.host === h.get("host")
    );
  } catch {
    return false;
  }
}
