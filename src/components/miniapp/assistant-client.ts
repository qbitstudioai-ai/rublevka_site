export type MiniAppSession = { greeting: string };
const openRequests = new Map<string, Promise<MiniAppSession>>();

export class ChatError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

export async function chatRequest<T>(operation: string, proof?: string, body?: object, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { "x-miniapp-client": "telegram" };
  if (proof) headers["x-miniapp-proof"] = proof;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/miniapp/" + operation, {
    method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), cache: "no-store", signal,
  });
  const data = await response.json();
  if (!response.ok && data?.status !== "delivery_unknown") throw new ChatError(data?.error, response.status);
  return data as T;
}

export function openMiniApp(initData: string) {
  const pending = openRequests.get(initData);
  if (pending) return pending;
  const next = chatRequest<MiniAppSession>("session", undefined, { initData }).finally(() => openRequests.delete(initData));
  openRequests.set(initData, next);
  return next;
}
