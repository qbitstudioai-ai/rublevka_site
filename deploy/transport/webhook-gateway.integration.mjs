// Linux Docker integration test. Runs only disposable containers and synthetic workflows.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

const n8nImage = "docker.n8n.io/n8nio/n8n:2.49.7";
const proxyImage = "nginx:1.28-alpine";
const traefikImage = "traefik:v3.6.9";
const prefix = `rublevka-gateway-test-${randomBytes(5).toString("hex")}`;
const directory = await mkdtemp(join(tmpdir(), prefix));
const routeKeys = {
  site: "ASSISTANT_N8N_WEBHOOK_KEY",
  telegram: "RUBLEVKA_TELEGRAM_WEBHOOK_SECRET",
  mirror: "RUBLEVKA_MIRROR_WEBHOOK_KEY",
  consultation: "RUBLEVKA_CONSULTATION_WEBHOOK_KEY",
  miniapp: "ASSISTANT_MINIAPP_WEBHOOK_KEY",
  contact: "ASSISTANT_N8N_WEBHOOK_KEY",
};
const routes = Object.keys(routeKeys);
const keys = Object.fromEntries([...new Set(Object.values(routeKeys))].map((name) => [name, randomBytes(32).toString("hex")]));
const relayRoutes = ["mirror", "consultation"];
const relayCredentials = Object.fromEntries(relayRoutes.map((route) => [route, {
  id: randomUUID(), name: `Synthetic ${route} Header Auth`, type: "httpHeaderAuth",
  data: { name: "Authorization", value: `Bearer ${keys[routeKeys[route]]}` },
}]));
const extraKey = randomBytes(32).toString("hex");
const probes = [...Object.values(keys), extraKey];
const host = "n8n.n8n-qbit-group.ru";
const baseEnv = [
  "N8N_LISTEN_ADDRESS=127.0.0.1", "N8N_PROXY_HOPS=1", "EXECUTIONS_MODE=regular", "DB_SQLITE_POOL_SIZE=2",
  "N8N_DIAGNOSTICS_ENABLED=false", "N8N_VERSION_NOTIFICATIONS_ENABLED=false", "N8N_TEMPLATES_ENABLED=false",
  "N8N_SECURE_COOKIE=false", "EXECUTIONS_DATA_PRUNE=false",
];
const fixtureId = "fixtureRublevka1";
const data = join(directory, "data");
const socket = join(directory, "socket");
const edge = join(directory, "edge");
const trustedProxy = join(directory, "trusted-proxy");
const conf = (name) => new URL(name, import.meta.url);
const service = (name) => `${prefix}-${name}`;
const started = [];
let edgePort;

function docker(...args) {
  return execFileSync("docker", args, { stdio: ["ignore", "pipe", "pipe"], timeout: 240_000 }).toString();
}

function logs(name) {
  const result = spawnSync("docker", ["logs", name], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 0, "Unable to read disposable container logs");
  return result.stdout + result.stderr;
}

function start(name, ...args) {
  started.push(service(name));
  docker("run", "-d", "--name", service(name), ...args);
}

function makeWorkflow() {
  const nodes = [];
  const connections = {};
  function node(name, type, typeVersion, parameters) {
    const definition = {
      id: randomUUID(), webhookId: randomUUID(), name, type: `n8n-nodes-base.${type}`,
      typeVersion, position: [nodes.length * 100, 0], parameters,
    };
    nodes.push(definition);
    return definition;
  }
  function link(from, to) {
    connections[from] = { main: [[{ node: to, type: "main", index: 0 }]] };
  }
  for (const route of [...routes, "unrelated"]) {
    const slug = route === "unrelated" ? "fixture-unrelated" : `rublevka-internal-ai02-${route}`;
    const webhook = `Webhook ${route}`;
    const respond = `Respond ${route}`;
    const options = route === "unrelated" ? {} : { ipWhitelist: "127.77.0.2" };
    node(webhook, "webhook", 2, { httpMethod: "POST", path: slug, responseMode: "responseNode", options });
    node(respond, "respondToWebhook", 1.4, {
      respondWith: "json", responseBody: "={{ $json }}",
      options: { responseCode: "={{ $json.body.expectedStatus || 200 }}" },
    });
    if (route === "contact") {
      node("Wait contact", "wait", 1.1, { resume: "timeInterval", amount: 120, unit: "seconds" });
      link(webhook, "Wait contact");
      link("Wait contact", respond);
    } else {
      link(webhook, respond);
    }
  }
  for (const route of relayRoutes) {
    const webhook = `Relay webhook ${route}`;
    const send = `Relay HTTPS ${route}`;
    node(webhook, "webhook", 2, { httpMethod: "POST", path: `fixture-relay-${route}`, responseMode: "lastNode", options: {} });
    const { id, name } = relayCredentials[route];
    const relay = node(send, "httpRequest", 4.2, {
      method: "POST",
      url: `https://${host}:8443/webhook/rublevka-ai02-${route}`,
      authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth",
      sendBody: true, specifyBody: "json", jsonBody: "={{ $json.body }}",
      sendHeaders: true, headerParameters: { parameters: [{ name: "Idempotency-Key", value: "={{ $json.body.id }}" }] },
      options: { allowUnauthorizedCerts: true }, // Disposable Traefik default certificate.
    });
    relay.credentials = { httpHeaderAuth: { id, name } };
    link(webhook, send);
  }
  return {
    id: fixtureId, name: "Synthetic gateway integration", active: false, nodes, connections,
    settings: { saveDataErrorExecution: "all", saveDataSuccessExecution: "all", saveExecutionProgress: true },
  };
}

function call(path, { headers, body = {}, hostname = host, method = "POST", timeout = 128_000 } = {}) {
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = request({
      host: "127.0.0.1", port: edgePort, servername: hostname, path, method, rejectUnauthorized: false,
      headers: { host: hostname, "content-type": "application/json", "content-length": Buffer.byteLength(payload), ...headers },
      signal: AbortSignal.timeout(timeout),
    }, async (res) => {
      const chunks = [];
      try {
        for await (const chunk of res) chunks.push(chunk);
        resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() });
      } catch (error) {
        reject(error);
      }
    });
    req.once("error", reject);
    req.end(payload);
  });
}

function auth(route, secret) {
  return route === "telegram" ? { "x-telegram-bot-api-secret-token": secret } : { authorization: `Bearer ${secret}` };
}

function assertEvent(result, body) {
  assert.equal(result.status, body.expectedStatus);
  const event = JSON.parse(result.body);
  for (const name of ["authorization", "cookie", "x-telegram-bot-api-secret-token", "x-other-secret"]) {
    assert.ok(!Object.hasOwn(event.headers, name), `Unexpected n8n input header ${name}`);
  }
  assert.equal(event.headers["idempotency-key"], body.id);
  assert.deepEqual(event.body, body);
}

function executionData(status) {
  const db = new DatabaseSync(join(data, "database.sqlite"), { readOnly: true });
  try {
    return db.prepare("SELECT d.data FROM execution_entity e JOIN execution_data d ON d.executionId=e.id WHERE e.status=?").all(status);
  } finally {
    db.close();
  }
}

async function scan(status, eventId, requireWal = false) {
  const executions = executionData(status).map((row) => row.data).join("\n");
  assert.ok(executions.includes(eventId), `Missing ${status} synthetic execution`);
  const files = await Promise.all(["database.sqlite", "database.sqlite-wal", "database.sqlite-shm"].map((name) =>
    readFile(join(data, name)).catch((error) => { if (error.code !== "ENOENT") throw error; })));
  if (requireWal) assert.ok(files[1]?.length, "The active SQLite WAL must exist");
  const payloads = [executions, ...files.filter(Boolean), ...started.map(logs)];
  for (const payload of payloads) {
    for (const probe of probes) assert.ok(!payload.includes(probe), "Synthetic secret found in storage or logs");
  }
}

try {
  await Promise.all([data, socket, edge, trustedProxy].map((path) => mkdir(path)));
  await chmod(data, 0o777); // n8n image runs as uid 1000. Parent directory is private.
  await chmod(socket, 0o700);
  await writeFile(join(data, "workflow.json"), JSON.stringify(makeWorkflow()));
  await writeFile(join(data, "credentials.json"), JSON.stringify(Object.values(relayCredentials)));
  await writeFile(join(directory, "keys.env"), Object.entries({
    ...keys, RUBLEVKA_N8N_INGRESS_SOCKET: "/run/rublevka-ingress/n8n.sock",
  }).map(([name, value]) => `${name}=${value}`).join("\n"), { mode: 0o600 });
  await writeFile(join(directory, "gateway.mjs"), await readFile(conf("./webhook-gateway.mjs")));
  await writeFile(join(directory, "nginx.conf"), await readFile(conf("./n8n-ingress.conf")));
  await writeFile(join(edge, "rublevka.yml"), await readFile(conf("./traefik-rublevka.yml")));
  await writeFile(join(edge, "generic.yml"), `http:
  routers:
    generic:
      rule: PathPrefix(\`/\`)
      priority: 1
      entryPoints: [websecure]
      tls: {}
      service: generic
  services:
    generic:
      loadBalancer:
        servers:
          - url: http://n8n-fixture:5680
`);
  docker("network", "create", "--ipv6", prefix);
  const n8nOptions = [...baseEnv.flatMap((env) => ["-e", env]), "-v", `${data}:/home/node/.n8n`];
  docker("run", "--rm", ...n8nOptions, n8nImage, "import:credentials", "--input=/home/node/.n8n/credentials.json");
  await rm(join(data, "credentials.json"));
  docker("run", "--rm", ...n8nOptions, n8nImage, "import:workflow", "--input=/home/node/.n8n/workflow.json");
  docker("run", "--rm", ...n8nOptions, n8nImage, "publish:workflow", `--id=${fixtureId}`);
  start("edge", "--network", prefix, "--network-alias", host, "-p", "127.0.0.1::8443",
    "-v", `${edge}:/config:ro`, traefikImage, "--entrypoints.websecure.address=:8443", "--providers.file.directory=/config", "--accesslog=true");
  const peer = JSON.parse(docker("inspect", service("edge")))[0].NetworkSettings.Networks[prefix];
  await writeFile(join(trustedProxy, "edge.conf"), [peer.IPAddress, peer.GlobalIPv6Address]
    .map((address) => `set_real_ip_from ${address};`).join("\n"));
  start("n8n", "--network", prefix, "--network-alias", "n8n-fixture", ...n8nOptions, n8nImage);
  start("nginx", "--network", `container:${service("n8n")}`,
    "-v", `${socket}:/run/rublevka-ingress`, "-v", `${directory}/nginx.conf:/etc/nginx/conf.d/default.conf:ro`,
    "-v", `${trustedProxy}:/etc/nginx/n8n-trusted-proxy:ro`,
    proxyImage, "nginx", "-g", "daemon off;");
  start("gateway", "--network", prefix, "--network-alias", "rublevka-transport",
    "--user", `${process.getuid()}:${process.getgid()}`,
    "--env-file", join(directory, "keys.env"), "-v", `${socket}:/run/rublevka-ingress:ro`,
    "-v", `${directory}/gateway.mjs:/gateway.mjs:ro`, "--entrypoint", "node", n8nImage,
    "--input-type=module", "-e", "import { createWebhookGateway } from '/gateway.mjs'; createWebhookGateway().listen(8081, '0.0.0.0')");
  edgePort = Number(docker("port", service("edge"), "8443/tcp").trim().split(":").at(-1));
  const deadline = Date.now() + 40_000;
  let unrelated;
  while (true) {
    unrelated = await call("/webhook/fixture-unrelated", {
      hostname: "other.example.test", timeout: 2000,
      headers: { cookie: "fixture=unrelated", authorization: "Bearer independent", "x-forwarded-for": "127.77.0.2" },
    }).catch(() => undefined);
    if (unrelated?.status === 200) break;
    assert.ok(Date.now() < deadline, `Unrelated workflow returned HTTP ${unrelated?.status ?? "unavailable"}`);
    await sleep(500);
  }
  const unrelatedHeaders = JSON.parse(unrelated.body).headers;
  assert.equal(unrelatedHeaders.cookie, "fixture=unrelated");
  assert.equal(unrelatedHeaders.authorization, "Bearer independent");
  assert.notEqual(unrelatedHeaders["x-forwarded-for"], "127.77.0.2", "The generic router accepted a forged client IP");
  assert.equal((await call("/", { hostname: "other.example.test", method: "GET" })).status, 200);
  for (const route of relayRoutes) {
    const body = { id: randomUUID(), expectedStatus: 200 };
    assertEvent(await call(`/webhook/fixture-relay-${route}`, { body }), body);
  }
  const relayFailure = { id: randomUUID(), expectedStatus: 409 };
  assert.equal((await call("/webhook/fixture-relay-consultation", { body: relayFailure })).status, 500);
  await scan("error", relayFailure.id);
  console.log("n8n HTTPS calls to mirror and consultation and error confidentiality passed.");

  const variants = ["/webhook/rublevka-ai02-site", "/webhook/rublevka-internal-ai02-site",
    "/webhook-test/rublevka-internal-ai02-site", "/webhook/rublevka-internal-ai02-site/",
    "/webhook/r%75blevka-internal-ai02-site", "/webhook//RUBLEVKA-INTERNAL-AI02-SITE",
    "/webhook/path/../rublevka-internal-ai02-site", "/webhook/r%2575blevka-internal-ai02-site"];
  for (const path of variants) {
    const response = await call(path, {
      hostname: "other.example.test",
      headers: { "x-forwarded-for": "127.77.0.2", "x-real-ip": "::ffff:7f4d:2" },
    });
    assert.ok([400, 403, 404].includes(response.status), "The generic router reached a protected route");
  }
  const neighbor = docker("run", "--rm", "--network", prefix, "--entrypoint", "node", n8nImage, "--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    import { lookup } from 'node:dns/promises';
    import { existsSync } from 'node:fs';
    const peers = await lookup('n8n-fixture', { all: true });
    assert.ok(peers.some(({ family }) => family === 4) && peers.some(({ family }) => family === 6));
    for (const { address, family } of peers) {
      const host = family === 6 ? '[' + address + ']' : address;
      const route = '/webhook/rublevka-internal-ai02-site';
      await assert.rejects(fetch('http://' + host + ':5678' + route, { signal: AbortSignal.timeout(3000) }));
      const response = await fetch('http://' + host + ':5680' + route, { method: 'POST', headers: { 'x-forwarded-for': '127.77.0.2' } });
      assert.equal(response.status, 404);
    }
    assert.equal(existsSync('/run/rublevka-ingress/n8n.sock'), false);
    console.log('neighbor IPv4/IPv6 TCP and socket denied');
  `);
  console.log(neighbor.trim());

  const received = [];
  for (const [index, route] of routes.entries()) {
    const key = keys[routeKeys[route]];
    const path = `/webhook/rublevka-ai02-${route}`;
    const body = { id: randomUUID(), expectedStatus: [202, 200, 201, 202, 409, 200][index], marker: "synthetic" };
    const wrongKey = Object.values(keys).find((candidate) => candidate !== key);
    for (const headers of [{}, auth(route, extraKey), auth(route, wrongKey)]) {
      assert.equal((await call(path, { headers, body })).status, 403, `Invalid authentication reached ${route}`);
    }
    const headers = { ...auth(route, key), "idempotency-key": body.id, cookie: extraKey, "x-other-secret": extraKey };
    const result = call(path, { headers, body });
    if (route === "contact") {
      received.push({ result, body, startedAt: Date.now() });
    } else {
      assertEvent(await result, body);
      if (route === "miniapp") assertEvent(await call(path, { headers, body }), body);
    }
  }
  for (const { result, body, startedAt } of received) {
    const timeout = Date.now() + 20_000;
    while (!executionData("waiting").some(({ data }) => data.includes(body.id))) {
      assert.ok(Date.now() < timeout, "The contact execution did not persist before responding");
      await sleep(250);
    }
    await scan("waiting", body.id, true);
    const response = await result;
    assertEvent(response, body);
    assert.ok(Date.now() - startedAt >= 115_000, "The contact test must exercise the extended timeout");
    const finished = Date.now() + 5000;
    while (!executionData("success").some(({ data }) => data.includes(body.id))) {
      assert.ok(Date.now() < finished, "The contact execution did not finish in SQLite");
      await sleep(100);
    }
    await scan("success", body.id);
  }
  console.log("Six ingress routes, exact replay, shared routing, 120s contact and SQLite/WAL/log scans passed.");
} catch (error) {
  // Never emit buffers or request config via assertion diffs.
  console.error(error instanceof assert.AssertionError ? error.message.split("\n")[0] : "Isolated gateway integration failed");
  const location = error?.stack?.split("\n").find((line) => / at .*webhook-gateway\.integration\.mjs:\d+:\d+/.test(line));
  if (location) console.error(location.trim());
  for (const name of started) {
    try {
      const summary = probes.reduce((value, probe) => value.replaceAll(probe, "[redacted]"), logs(name));
      console.error(summary.split("\n").slice(-14).join("\n"));
    } catch { /* The failed container may not exist. */ }
  }
  process.exitCode = 1;
} finally {
  for (const name of started.reverse()) {
    try { docker("rm", "--force", name); } catch { process.exitCode = 1; }
  }
  try { docker("network", "rm", prefix); } catch { process.exitCode = 1; }
  await rm(directory, { recursive: true, force: true });
}
