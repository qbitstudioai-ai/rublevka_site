import assert from "node:assert/strict";
import test from "node:test";
import { requestPhotoUpload } from "./photo-upload";

const file = new File(["photo"], "sample.jpg", { type: "image/jpeg" });

test("a stalled gallery upload reports a timeout even after response headers arrive", async (t) => {
  const controller = new AbortController();
  let markStarted: () => void;
  const started = new Promise<void>((resolve) => { markStarted = resolve; });
  t.mock.method(AbortSignal, "timeout", () => controller.signal);
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/admin/site/media/upload");
    assert.equal(init.body, file);
    assert.equal(init.signal, controller.signal);
    return new Response(new ReadableStream({
      start(stream) {
        init.signal?.addEventListener("abort", () => stream.error(init.signal?.reason), { once: true });
        markStarted();
      },
    }));
  });
  const upload = requestPhotoUpload(file);
  await started;
  controller.abort(new DOMException("Test timeout", "TimeoutError"));
  await assert.rejects(upload, /Сервер не ответил вовремя/);
});

test("the browser resizes large photos before sending, including small files with too many pixels", async (t) => {
  const drawn: Array<[number, number]> = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage: () => drawn.push([canvas.width, canvas.height]) }),
    toBlob: (callback: (blob: Blob) => void) => callback(new Blob(["compressed"], { type: "image/webp" })),
  };
  const close = t.mock.fn();
  const oldBitmap = globalThis.createImageBitmap;
  globalThis.createImageBitmap = (async () => ({ width: 8160, height: 3768, close })) as typeof createImageBitmap;
  const oldDocument = globalThis.document;
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => canvas } });
  t.after(() => {
    if (oldBitmap) globalThis.createImageBitmap = oldBitmap;
    else Reflect.deleteProperty(globalThis, "createImageBitmap");
    if (oldDocument) Object.defineProperty(globalThis, "document", { configurable: true, value: oldDocument });
    else Reflect.deleteProperty(globalThis, "document");
  });
  const send = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    assert.ok(init.body instanceof Blob);
    assert.equal(init.body.type, "image/webp");
    assert.ok(init.body.size < 8 * 1024 * 1024);
    return Response.json({ asset: { id: "compressed-upload" } });
  });
  const oversized = new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.jpg", { type: "image/jpeg" });
  for (const photo of [oversized, file]) {
    assert.equal((await requestPhotoUpload(photo)).id, "compressed-upload");
  }
  assert.deepEqual(drawn, [[2400, 1108], [2400, 1108]]);
  assert.equal(send.mock.callCount(), 2);
  assert.equal(close.mock.callCount(), 2);
});

test("a large unreadable file gets a useful error without making a request", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const oversized = new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.jpg");
  await assert.rejects(requestPhotoUpload(oversized), /Не удалось подготовить фотографию/);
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
