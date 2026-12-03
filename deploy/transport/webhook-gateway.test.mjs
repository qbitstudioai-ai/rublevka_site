import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { test } from "node:test";
import { createWebhookGateway } from "./webhook-gateway.mjs";

const keys = {
  site: "ASSISTANT_N8N_WEBHOOK_KEY",
  telegram: "RUBLEVKA_TELEGRAM_WEBHOOK_SECRET",
  mirror: "RUBLEVKA_MIRROR_WEBHOOK_KEY",
  consultation: "RUBLEVKA_CONSULTATION_WEBHOOK_KEY",
  miniapp: "ASSISTANT_MINIAPP_WEBHOOK_KEY",
  contact: "ASSISTANT_N8N_WEBHOOK_KEY",
};
const id = "054c8781-b9c3-4f15-83b0-5d4bab7d8460";

test("six isolated routes strip credentials and preserve exact bytes and idempotency results", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "rublevka-gateway-"));
  const nonce = randomBytes(8).toString("hex");
  const socket = process.platform === "win32" ? `\\\\.\\pipe\\rublevka-${nonce}` : join(directory, "n8n.sock");
  const env = Object.fromEntries([...new Set(Object.values(keys))].map((name) => [name, randomBytes(32).toString("hex")]));
  env.RUBLEVKA_N8N_INGRESS_SOCKET = socket;
  assert.throws(() => createWebhookGateway({ env: { ...env, [keys.mirror]: env[keys.site] } }), /configuration/);
  const accepted = new Map();
  let upstreamHits = 0;
  const upstream = createServer(async (req, res) => {
    upstreamHits++;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const route = req.url.replace("/webhook/rublevka-internal-ai02-", "");
    const body = Buffer.concat(chunks).toString();
    assert.ok(Object.hasOwn(keys, route));
    assert.equal(req.method, "POST");
    assert.equal(req.headers["content-type"], "application/json");
    assert.equal(req.headers["idempotency-key"], id);
    assert.deepEqual(Object.keys(req.headers).sort(), ["connection", "content-length", "content-type", "host", "idempotency-key"]);
    const forcedStatus = new Map([['{"malformed":true}', 400], ['{"unavailable":true}', 503]]).get(body);
    const previous = accepted.get(route);
    if (!previous) accepted.set(route, body);
    const status = forcedStatus ?? (previous ? previous === body ? 200 : 409 : route === "contact" ? 200 : 202);
    res.writeHead(status, {
      "content-type": "application/json",
      "retry-after": "5",
      "set-cookie": "internal=discard",
    });
    res.end(body);
  });
  const gateway = createWebhookGateway({ env });
  t.after(async () => {
    gateway.closeAllConnections();
    upstream.closeAllConnections();
    await Promise.all([gateway, upstream].map((server) => new Promise((resolve) => server.close(resolve))));
    await rm(directory, { recursive: true, force: true });
  });
  upstream.listen(socket);
  gateway.listen(0, "127.0.0.1");
  await Promise.all([once(upstream, "listening"), once(gateway, "listening")]);

  function send(path, headers = {}, body = '{ "message" : "test" }', method = "POST") {
    return new Promise((resolve, reject) => {
      const req = request({
        host: "127.0.0.1", port: gateway.address().port, path, method,
        headers: { "content-type": "application/json", "idempotency-key": id, ...headers },
      }, async (res) => {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() });
      });
      req.on("error", reject);
      req.end(body);
    });
  }

  for (const [name, key] of Object.entries(keys)) {
    const path = `/webhook/rublevka-ai02-${name}`;
    const telegram = name === "telegram";
    const sign = (token) => telegram
      ? { "x-telegram-bot-api-secret-token": token }
      : { authorization: `Bearer ${token}` };
    const before = upstreamHits;
    assert.equal((await send(path)).status, 403);
    assert.equal((await send(path, sign("incorrect"))).status, 403);
    assert.equal((await send(path, sign(env[telegram ? keys.site : keys.telegram]))).status, 403);
    assert.equal((await send(path, sign([env[key], env[key]]))).status, 403);
    assert.equal((await send(path + "/", sign(env[key]))).status, 404);
    assert.equal((await send(path + "?private=1", sign(env[key]))).status, 404);
    assert.equal((await send(path, sign(env[key]), undefined, "GET")).status, 405);
    assert.equal((await send(path, sign(env[key]), JSON.stringify({ leak: env[key] }))).status, 400);
    const escaped = env[key].replace(/./g, (char) => `\\u00${char.charCodeAt(0).toString(16)}`);
    assert.equal((await send(path, sign(env[key]), `{"leak":"${escaped}"}`)).status, 400);
    assert.equal((await send(path, { ...sign(env[key]), "content-encoding": "gzip" })).status, 415);
    assert.equal((await send(path, sign(env[key]), " ".repeat(128 * 1024 + 1))).status, 413);
    assert.equal(upstreamHits, before);
    const auth = { ...sign(env[key]), cookie: "test=discard", "x-other-secret": "discard", "x-forwarded-for": "127.0.0.2" };
    const result = await send(path, auth);
    assert.equal(result.status, name === "contact" ? 200 : 202);
    assert.equal(result.body, '{ "message" : "test" }');
    assert.equal(result.headers["retry-after"], "5");
    assert.equal(result.headers["set-cookie"], undefined);
    assert.equal((await send(path, auth)).status, 200);
    assert.equal((await send(path, auth, '{"changed":true}')).status, 409);
  }
  assert.equal(accepted.size, 6);
  assert.equal(upstreamHits, 18);
  const contactAuth = { authorization: `Bearer ${env[keys.contact]}` };
  assert.equal((await send("/webhook/rublevka-ai02-contact", contactAuth, '{"malformed":true}')).status, 400);
  const retry = await send("/webhook/rublevka-ai02-contact", contactAuth, '{"unavailable":true}');
  assert.equal(retry.status, 503);
  assert.equal(retry.headers["retry-after"], "5");
  for (const path of ["/v1/operator/health", "/webhook/rublevka-internal-ai02-site", "/webhook-test/rublevka-ai02-site", "/webhook/rublevka-ai02-sit%65"]) {
    assert.equal((await send(path)).status, 404);
  }
});
