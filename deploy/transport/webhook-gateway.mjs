import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, request } from "node:http";
import { isAbsolute } from "node:path";

const routes = new Map([
  ["site", "ASSISTANT_N8N_WEBHOOK_KEY"],
  ["telegram", "RUBLEVKA_TELEGRAM_WEBHOOK_SECRET"],
  ["mirror", "RUBLEVKA_MIRROR_WEBHOOK_KEY"],
  ["consultation", "RUBLEVKA_CONSULTATION_WEBHOOK_KEY"],
  ["miniapp", "ASSISTANT_MINIAPP_WEBHOOK_KEY"],
  ["contact", "ASSISTANT_N8N_WEBHOOK_KEY"],
].map(([route, key]) => [`/webhook/rublevka-ai02-${route}`, {
  key,
  internalPath: `/webhook/rublevka-internal-ai02-${route}`,
  telegram: route === "telegram",
}]));

const MAX_BODY = 128 * 1024;
const MAX_RESPONSE = 512 * 1024;
const MAX_ACTIVE_PER_ROUTE = 32;
const RESPONSE_TIMEOUT = 130_000;
const digest = (value) => createHash("sha256").update(value).digest();

function error(res, status, code, headers = {}) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { ...headers, "content-type": "application/json", connection: "close" });
  res.end(JSON.stringify({ error: code }));
}

function upstreamResponse(socketPath, route, headers, body, res) {
  const upstream = request({
    socketPath,
    method: "POST",
    path: route.internalPath,
    headers: { ...headers, host: "localhost", "content-length": body.length },
    agent: false,
  });
  const timeout = setTimeout(() => {
    error(res, 504, "upstream_timeout");
    upstream.destroy();
  }, RESPONSE_TIMEOUT);
  res.once("close", () => {
    clearTimeout(timeout);
    upstream.destroy();
  });
  upstream.on("error", () => error(res, 502, "upstream_unavailable"));
  upstream.on("response", (reply) => {
    let length = 0;
    const chunks = [];
    reply.on("error", () => error(res, 502, "upstream_unavailable"));
    reply.on("data", (chunk) => {
      length += chunk.length;
      if (length > MAX_RESPONSE) {
        error(res, 502, "upstream_response_too_large");
        upstream.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    reply.on("end", () => {
      if (res.destroyed || res.writableEnded) return;
      const responseHeaders = {};
      for (const name of ["content-type", "retry-after"]) {
        if (typeof reply.headers[name] === "string") responseHeaders[name] = reply.headers[name];
      }
      res.writeHead(reply.statusCode, responseHeaders);
      res.end(Buffer.concat(chunks));
    });
  });
  upstream.end(body);
}

export function createWebhookGateway({ env = process.env } = {}) {
  const socketPath = env.RUBLEVKA_N8N_INGRESS_SOCKET;
  const secrets = new Map([...routes.values()].map(({ key }) => [key, env[key]]));
  const values = [...secrets.values()];
  if (!socketPath || !isAbsolute(socketPath) ||
    values.some((secret) => !/^[A-Za-z0-9_-]{32,128}$/.test(secret ?? "")) ||
    new Set(values).size !== values.length) {
    throw new Error("Invalid webhook gateway configuration");
  }
  const expected = new Map([...secrets].map(([key, value]) => [key, digest(value)]));
  const containsSecret = (value) => values.some((secret) => value.includes(secret));
  const active = new Map([...routes.values()].map((route) => [route, 0]));

  const server = createServer({ headersTimeout: 10_000, requestTimeout: 15_000, connectionsCheckingInterval: 1000 }, (req, res) => {
    const route = routes.get(req.url);
    if (!route) return error(res, 404, "route_not_found");
    if (req.method !== "POST") return error(res, 405, "method_not_allowed", { allow: "POST" });

    const auth = req.headersDistinct[route.telegram ? "x-telegram-bot-api-secret-token" : "authorization"];
    const token = auth?.length === 1 && (route.telegram ? auth[0] : /^Bearer ([A-Za-z0-9_-]+)$/i.exec(auth[0])?.[1]);
    if (!token || !timingSafeEqual(digest(token), expected.get(route.key))) {
      return error(res, 403, "unauthorized");
    }

    const contentType = req.headersDistinct["content-type"];
    const encoding = req.headers["content-encoding"];
    if (contentType?.length !== 1 || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i.test(contentType[0]) ||
      (encoding !== undefined && encoding.toLowerCase() !== "identity")) {
      return error(res, 415, "unsupported_media_type");
    }
    if (Number(req.headers["content-length"]) > MAX_BODY) return error(res, 413, "body_too_large");
    const headers = { "content-type": contentType[0] };
    const id = req.headersDistinct["idempotency-key"];
    if (id) {
      if (id.length !== 1 || !/^[A-Za-z0-9_.:-]{1,128}$/.test(id[0]) || containsSecret(id[0])) {
        return error(res, 400, "invalid_idempotency_key");
      }
      headers["idempotency-key"] = id[0];
    }
    if (active.get(route) >= MAX_ACTIVE_PER_ROUTE) {
      return error(res, 429, "too_many_requests", { "retry-after": "5" });
    }
    active.set(route, active.get(route) + 1);
    res.once("close", () => active.set(route, active.get(route) - 1));

    const chunks = [];
    let length = 0;
    req.on("error", () => error(res, 400, "invalid_request"));
    req.on("data", (chunk) => {
      if (res.writableEnded) return;
      length += chunk.length;
      if (length > MAX_BODY) return error(res, 413, "body_too_large");
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (res.writableEnded || res.destroyed) return;
      const body = Buffer.concat(chunks);
      // Check raw and JSON-escaped values without changing the bytes used for deduplication.
      const decoded = body.toString("utf8").replace(/\\u00([0-7][\da-f])/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      if (containsSecret(decoded)) return error(res, 400, "invalid_request");
      upstreamResponse(socketPath, route, headers, body, res);
    });
  });
  server.on("checkContinue", (req, res) => {
    // The supported senders do not use Expect. Reject it before accepting a body.
    error(res, 417, "expectation_failed");
  });
  return server;
}
