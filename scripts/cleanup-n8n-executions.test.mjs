import assert from "node:assert/strict";
import test from "node:test";
import { runExecutionRetention } from "./cleanup-n8n-executions.mjs";

const config = {
  apiUrl: "https://n8n.example.test/api/v1",
  apiKey: "test-key",
  workflowId: "rublevka",
  activeVersionId: "version-066",
};
const old = "2026-12-04T11:59:59.999Z";
const boundary = "2026-12-04T12:00:00.000Z";
const published = { id: "rublevka", activeVersionId: "version-066", isArchived: false };

function row(id, status = "success", stoppedAt = old, extra = {}) {
  return { id: String(id), workflowId: "rublevka", status, stoppedAt, ...extra };
}

function scenario(reply, overrides = {}) {
  const requests = [];
  const delays = [];
  const run = () => runExecutionRetention({ ...config, ...overrides }, {
    now: () => Date.parse("2026-12-07T12:00:00.000Z"),
    sleep: async (delay) => { delays.push(delay); },
    fetch: async (url, options) => {
      assert.equal(url.origin, "https://n8n.example.test");
      assert.equal(options.headers["X-N8N-API-KEY"], "test-key");
      assert.equal(options.redirect, "error");
      requests.push(`${options.method} ${url.pathname}`);
      if (url.pathname === "/api/v1/workflows/rublevka") {
        assert.equal(url.searchParams.get("excludePinnedData"), "true");
      }
      if (url.pathname === "/api/v1/executions") {
        assert.equal(url.searchParams.get("workflowId"), "rublevka");
      }
      if (url.pathname.startsWith("/api/v1/executions") && options.method === "GET") {
        assert.equal(url.searchParams.get("includeData"), "false");
      }
      const body = await reply(url.pathname.slice("/api/v1/".length), url.searchParams, options.method);
      return body instanceof Response ? body : Response.json(body);
    },
  });
  return { run, requests, delays };
}

function page(data, nextCursor = null) {
  return { data, nextCursor };
}

test("dry run counts only completed executions strictly older than 72 hours across pages", async () => {
  const { run, requests } = scenario((path, query) => {
    if (path === "workflows/rublevka") return published;
    if (query.get("status") === "running") return page([row(10, "running"), row(11, "running")]);
    if (query.get("cursor") === "next+/=") {
      return page([
        row(1), row(2, "error"), row(3, "crashed"),
        row(4, "success", boundary), row(5, "success", null), row(6, "waiting"),
        row(7, "new"), row(8, "unknown"), row(9, "canceled"),
        row(11), row(12, "success", old, { waitTill: old }),
        row(13, "success", "2026-11-31T12:00:00.000Z"),
      ]);
    }
    return page([row(1)], "next+/=");
  });
  const result = await run();
  assert.equal(result.eligible, 3);
  assert.equal(result.retained, 10);
  assert.equal(result.deleted, 0);
  assert.equal(requests.length, 4);
  assert.ok(requests.every((request) => request.startsWith("GET ")));
});

test("an apply run never deletes when a later page contains another workflow", async () => {
  const { run, requests } = scenario((path, query) => {
    if (path === "workflows/rublevka") return published;
    return query.has("cursor")
      ? page([row(2, "success", old, { workflowId: "other-project" })])
      : page([row(1)], "next");
  }, { mode: "apply" });
  await assert.rejects(run, /execution_scope_mismatch/);
  assert.ok(requests.every((request) => request.startsWith("GET ")));
});

test("execution access stops when the published version changes", async () => {
  const { run, requests } = scenario(() => ({ ...published, activeVersionId: "draft-or-new-release" }));
  await assert.rejects(run, /workflow_mismatch/);
  assert.deepEqual(requests, ["GET /api/v1/workflows/rublevka"]);
});

test("apply rechecks each candidate and handles an already removed execution and transient API failures", async () => {
  let listAttempts = 0;
  let deleteAttempts = 0;
  const { run, requests, delays } = scenario((path, query, method) => {
    if (path === "workflows/rublevka") return published;
    if (path === "executions") {
      if (query.has("status")) return page([]);
      if (++listAttempts === 1) return new Response(null, { status: 429, headers: { "Retry-After": "2" } });
      return page([row(1), row(2), row(3), row(4)]);
    }
    if (path === "executions/1" && method === "GET") return row(1);
    if (path === "executions/1" && method === "DELETE") {
      return new Response(null, { status: ++deleteAttempts === 1 ? 503 : 200 });
    }
    if (path === "executions/2") return row(2, "waiting");
    if (path === "executions/3") return new Response(null, { status: 404 });
    if (path === "executions/4" && method === "GET") return row(4);
    return new Response(null, { status: 404 });
  }, { mode: "apply" });
  const result = await run();
  assert.equal(result.eligible, 4);
  assert.equal(result.deleted, 1);
  assert.equal(result.skippedChanged, 1);
  assert.equal(result.skippedMissing, 2);
  assert.deepEqual(delays, [2000, 1000]);
  assert.deepEqual(requests.filter((request) => request.startsWith("DELETE ")), [
    "DELETE /api/v1/executions/1", "DELETE /api/v1/executions/1", "DELETE /api/v1/executions/4",
  ]);
});

test("a repeated cursor and a permanent API error stop without writes", async () => {
  for (const [response, error] of [
    [() => page([row(1)], "repeated"), /invalid_page/],
    [() => new Response("sensitive upstream body", { status: 403 }), /^Error: api_http_403$/],
  ]) {
    const { run, requests } = scenario((path) => path.startsWith("workflows") ? published : response(), {
      mode: "apply",
    });
    await assert.rejects(run, error);
    assert.ok(requests.every((request) => request.startsWith("GET ")));
  }
});

test("a permanent failure after a deletion preserves only technical counts", async () => {
  const { run } = scenario((path, query) => {
    if (path === "workflows/rublevka") return published;
    if (path === "executions") return page(query.has("status") ? [] : [row(1), row(2)]);
    if (path === "executions/1") return row(1);
    return new Response("sensitive upstream body", { status: 403 });
  }, { mode: "apply" });
  await assert.rejects(run, (error) => {
    assert.equal(error.message, "api_http_403");
    assert.equal(error.result.deleted, 1);
    assert.equal(error.result.eligible, 2);
    assert.doesNotMatch(JSON.stringify(error), /sensitive upstream body|test-key/);
    return true;
  });
});
