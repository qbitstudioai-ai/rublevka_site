import assert from "node:assert/strict";
import test from "node:test";
import { requestPhotoUpload } from "./photo-upload";

const file = new File(["photo"], "sample.jpg", { type: "image/jpeg" });

test("a stalled gallery upload reports a timeout even after response headers arrive", async (t) => {
  const controller = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => controller.signal);
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/admin/site/media/upload");
    assert.equal(init.body, file);
    assert.equal(init.signal, controller.signal);
    return new Response(new ReadableStream({
      start(stream) {
        init.signal?.addEventListener("abort", () => stream.error(init.signal?.reason), { once: true });
      },
    }));
  });
  const upload = requestPhotoUpload(file);
  await Promise.resolve();
  controller.abort(new DOMException("Test timeout", "TimeoutError"));
  await assert.rejects(upload, /Сервер не ответил вовремя/);
});

test("an oversized file is rejected without sending it to the server", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const oversized = new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.jpg");
  await assert.rejects(requestPhotoUpload(oversized), /Максимальный размер файла — 8 МБ/);
  assert.equal(send.mock.callCount(), 0);
});

test("the photo uploader preserves CMS errors and handles non-JSON proxy errors", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Выберите фотографию." }, { status: 400 }));
  await assert.rejects(requestPhotoUpload(file), /Выберите фотографию/);
  send.mock.mockImplementation(async () => new Response("<html>", { status: 413 }));
  await assert.rejects(requestPhotoUpload(file), /Максимальный размер файла — 8 МБ/);
  send.mock.mockImplementation(async () => new Response("<html>", { status: 502 }));
  await assert.rejects(requestPhotoUpload(file), /Не удалось загрузить фотографию/);
});
