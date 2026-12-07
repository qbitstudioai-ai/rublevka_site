import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const retentionMs = 72 * 60 * 60 * 1000;
const completedStatuses = new Set(["success", "error", "crashed"]);
const maxAttempts = 4;
const maxRetryDelayMs = 30_000;

class RetentionError extends Error {}

function apiRoot(config) {
  const { apiUrl, apiKey, workflowId, activeVersionId, mode } = config;
  const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]+$/.test(id);
  if (!apiKey?.trim() || !validId(workflowId) || !validId(activeVersionId)) {
    throw new RetentionError("missing_or_invalid_configuration");
  }
  if (mode !== undefined && mode !== "dry-run" && mode !== "apply") {
    throw new RetentionError("invalid_mode");
  }
  let url;
  try {
    url = new URL(apiUrl);
  } catch {
    throw new RetentionError("invalid_api_url");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash
    || !url.pathname.endsWith("/api/v1")) {
    throw new RetentionError("invalid_api_url");
  }
  return url.href + "/";
}

function retryDelay(retryAfter, attempt, now) {
  if (retryAfter && /^\d+$/.test(retryAfter)) return Number(retryAfter) * 1000;
  const date = retryAfter ? Date.parse(retryAfter) : NaN;
  if (Number.isFinite(date)) return Math.max(0, date - now());
  return 1000 * 2 ** (attempt - 1);
}

function createRequest(config, dependencies) {
  const root = apiRoot(config);
  const { fetch, sleep, now } = dependencies;
  return async (path, query, { method = "GET", allowMissing = false } = {}) => {
    const url = new URL(path, root);
    url.search = new URLSearchParams(query).toString();
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let response;
      try {
        response = await fetch(url, {
          method,
          redirect: "error",
          headers: { Accept: "application/json", "X-N8N-API-KEY": config.apiKey },
          signal: AbortSignal.timeout(15_000),
        });
      } catch {
        if (attempt === maxAttempts) throw new RetentionError("api_unreachable");
        await sleep(retryDelay(null, attempt, now));
        continue;
      }

      if (response.ok && method === "GET") {
        try {
          return await response.json();
        } catch {
          if (attempt === maxAttempts) throw new RetentionError("invalid_api_response");
          await sleep(retryDelay(null, attempt, now));
          continue;
        }
      }
      await response.body?.cancel().catch(() => {});
      if (response.ok) return true;
      if (allowMissing && response.status === 404) return null;
      const { status } = response;
      const delay = retryDelay(response.headers.get("Retry-After"), attempt, now);
      if ((status !== 429 && status !== 408 && status < 500)
        || attempt === maxAttempts || delay > maxRetryDelayMs) {
        throw new RetentionError(`api_http_${status}`);
      }
      await sleep(delay);
    }
  };
}

function executionId(execution, workflowId) {
  if (execution?.workflowId !== workflowId) {
    throw new RetentionError("execution_scope_mismatch");
  }
  if (typeof execution.id !== "string" || !/^[1-9]\d*$/.test(execution.id)) {
    throw new RetentionError("invalid_execution_id");
  }
  return execution.id;
}

function qualifies(execution, cutoff) {
  if (!completedStatuses.has(execution.status) || execution.waitTill != null
    || execution.deletedAt != null || typeof execution.stoppedAt !== "string") {
    return false;
  }
  const stoppedAt = Date.parse(execution.stoppedAt);
  return stoppedAt < cutoff && new Date(stoppedAt).toISOString() === execution.stoppedAt;
}

async function collectExecutions(request, workflowId, cutoff) {
  const executions = new Map();
  // The unfiltered API list excludes running executions on n8n 2.49.7.
  for (const status of [undefined, "running"]) {
    const query = { workflowId, includeData: "false", limit: "100" };
    if (status) query.status = status;
    const cursors = new Set();
    do {
      const page = await request("executions", query);
      const cursor = page?.nextCursor;
      if (!Array.isArray(page?.data) || (cursor !== null
        && (typeof cursor !== "string" || !cursor || cursors.has(cursor) || !page.data.length))) {
        throw new RetentionError("invalid_page");
      }
      for (const execution of page.data) {
        const id = executionId(execution, workflowId);
        const eligible = status !== "running" && qualifies(execution, cutoff);
        executions.set(id, eligible && executions.get(id) !== false);
      }
      query.cursor = cursor;
      cursors.add(cursor);
    } while (query.cursor !== null);
  }
  return executions;
}

export async function runExecutionRetention(config, dependencies = {}) {
  const now = dependencies.now ?? Date.now;
  const request = createRequest(config, { now, fetch: dependencies.fetch ?? fetch, sleep: dependencies.sleep ?? sleep });
  const { workflowId, activeVersionId, mode = "dry-run" } = config;
  const cutoff = now() - retentionMs;
  const verifyWorkflow = async () => {
    const workflow = await request(`workflows/${workflowId}`, { excludePinnedData: "true" });
    if (workflow?.id !== workflowId || workflow.activeVersionId !== activeVersionId || workflow.isArchived !== false) {
      throw new RetentionError("workflow_mismatch");
    }
  };
  await verifyWorkflow();
  const executions = await collectExecutions(request, workflowId, cutoff);
  const candidates = [...executions.keys()].filter((id) => executions.get(id));
  const result = {
    mode, workflowId, activeVersionId, cutoff: new Date(cutoff).toISOString(),
    eligible: candidates.length, retained: executions.size - candidates.length,
    deleted: 0, skippedChanged: 0, skippedMissing: 0,
  };
  if (mode === "dry-run" || !candidates.length) return result;

  try {
    await verifyWorkflow();
    for (const id of candidates) {
      const path = `executions/${id}`;
      const execution = await request(path, { includeData: "false" }, { allowMissing: true });
      if (execution === null) {
        result.skippedMissing++;
        continue;
      }
      if (executionId(execution, workflowId) !== id) {
        throw new RetentionError("execution_id_mismatch");
      }
      if (!qualifies(execution, cutoff)) {
        result.skippedChanged++;
        continue;
      }
      if (await request(path, {}, { method: "DELETE", allowMissing: true })) {
        result.deleted++;
      } else {
        result.skippedMissing++;
      }
    }
  } catch (error) {
    const failure = error instanceof RetentionError ? error : new RetentionError("unexpected_error");
    failure.result = result;
    throw failure;
  }
  return result;
}

async function loadApiKey() {
  const directory = process.env.CREDENTIALS_DIRECTORY;
  if (!directory) return process.env.RUBLEVKA_N8N_RETENTION_API_KEY?.trim();
  try {
    return (await readFile(join(directory, "n8n-api-key"), "utf8")).trim();
  } catch {
    throw new RetentionError("credential_unavailable");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runExecutionRetention({
      apiUrl: process.env.RUBLEVKA_N8N_RETENTION_API_URL,
      apiKey: await loadApiKey(),
      workflowId: process.env.RUBLEVKA_N8N_RETENTION_WORKFLOW_ID,
      activeVersionId: process.env.RUBLEVKA_N8N_RETENTION_ACTIVE_VERSION_ID,
      mode: process.env.RUBLEVKA_N8N_RETENTION_MODE,
    });
    console.log(JSON.stringify({ event: "n8n_execution_retention", ...result }));
  } catch (error) {
    console.error(JSON.stringify({
      event: "n8n_execution_retention_failed",
      code: error instanceof RetentionError ? error.message : "unexpected_error",
      ...(error instanceof RetentionError ? error.result : undefined),
    }));
    process.exitCode = 1;
  }
}
