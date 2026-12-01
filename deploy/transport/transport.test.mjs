import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { createTransport, deliverGuest } from "./transport.mjs";

const fake = {
  RUBLEVKA_SITE_ORIGIN: "https://rublevka.example",
  RUBLEVKA_TELEGRAM_GROUP_ID: "-1005677115207",
  RUBLEVKA_TELEGRAM_BOT_TOKEN: "1234567890:" + "x".repeat(35),
  ASSISTANT_OPERATOR_KEY: "a".repeat(64),
  ASSISTANT_N8N_CALLBACK_KEY: "b".repeat(64),
  TRANSPORT_OPERATOR_TOKEN: "c".repeat(64),
  TRANSPORT_CALLBACK_TOKEN: "d".repeat(64),
  TRANSPORT_TELEGRAM_TOKEN: "e".repeat(64),
  TRANSPORT_GUEST_TOKEN: "f".repeat(64),
  ASSISTANT_TELEGRAM_CLIENT_KEY: "g".repeat(64),
  ASSISTANT_TELEGRAM_DELIVERY_KEY: "h".repeat(64),
};

test("keeps operator authorization and only accepts a bound chat for typing", async () => {
  const calls = [];
  const server = createTransport(fake, async (url, options) => {
    const payload = JSON.parse(options.body);
    calls.push({ url, options, payload });
    if (url.endsWith("/typing")) {
      if (payload.chatId !== "1053542526" || payload.userId !== payload.chatId)
        return Response.json({ error: "dialog_not_found" }, { status: 404 });
      return Response.json({ allowed: true });
    }
    return Response.json({ ok: true });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const root = `http://127.0.0.1:${server.address().port}`;
  const request = (path, token, body) => fetch(root + path, { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  try {
    assert.deepEqual(await (await fetch(root + "/healthz")).json(), { ok: true });
    assert.equal((await request("/v1/guest/session", fake.TRANSPORT_OPERATOR_TOKEN, {})).status, 401);
    assert.equal((await request("/v1/guest/claim", fake.TRANSPORT_GUEST_TOKEN, {})).status, 404);
    assert.equal((await request("/v1/guest/start", fake.TRANSPORT_GUEST_TOKEN, {})).status, 404);
    assert.equal((await request("/v1/telegram/sendPhoto", fake.TRANSPORT_TELEGRAM_TOKEN, {})).status, 404);
    assert.equal((await request("/v1/telegram/sendMessage", fake.TRANSPORT_TELEGRAM_TOKEN,
      { chat_id: "1053542526", message_thread_id: 3, text: "Test" })).status, 400);
    assert.equal(calls.length, 0);
    assert.equal((await request("/v1/telegram/createForumTopic", fake.TRANSPORT_TELEGRAM_TOKEN,
      { chat_id: fake.RUBLEVKA_TELEGRAM_GROUP_ID, name: "Гость • abcd1234" })).status, 200);
    assert.equal((await request("/v1/site/operator/dialog/state", fake.TRANSPORT_OPERATOR_TOKEN, {})).status, 200);
    assert.equal((await request("/v1/site/callback/callback", fake.TRANSPORT_CALLBACK_TOKEN, {})).status, 200);
    assert.equal((await request("/v1/guest/typing", fake.TRANSPORT_GUEST_TOKEN, { chatId: "2053542526" })).status, 404);
    assert.equal((await request("/v1/guest/typing", fake.TRANSPORT_GUEST_TOKEN,
      { chatId: "1053542526", userId: "1053542526" })).status, 200);
    const signed = calls.at(-2).options;
    assert.equal(signed.headers["X-Assistant-Signature"], createHmac("sha256", fake.ASSISTANT_TELEGRAM_CLIENT_KEY)
      .update(signed.headers["X-Assistant-Timestamp"] + ".").update(signed.body).digest("hex"));
    assert.deepEqual(calls.at(-1).payload, { chat_id: 1053542526, action: "typing" });
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("uses the current site origin for approved cards and retries acknowledgement without resending", async () => {
  const job = { chatId: "1053542526", messageId: "message", dialogId: "dialog", lease: "lease",
    part: { text: "Дом", url: "/prozhivanie", photo: "/images/house.webp" } };
  const settings = { origin: "https://new.example", guest: { delivery: fake.ASSISTANT_TELEGRAM_DELIVERY_KEY } };
  let acks = 0;
  let sends = 0;
  const result = await deliverGuest(settings, {
    site: async (operation, key, body) => {
      assert.equal(key, settings.guest.delivery);
      if (operation === "claim") return { status: 200, data: { job } };
      if (operation === "start") return { status: 200, data: { job } };
      assert.deepEqual(body, { dialogId: "dialog", messageId: "message", lease: "lease", result: "sent" });
      if (++acks === 1) throw new Error("link lost");
      return { status: 200, data: { status: "duplicate" } };
    },
    telegram: async (method, body) => {
      sends++;
      assert.equal(method, "sendPhoto");
      assert.equal(body.chat_id, 1053542526);
      assert.equal(body.photo, "https://new.example/images/house.webp");
      assert.equal(body.reply_markup.inline_keyboard[0][0].url, "https://new.example/prozhivanie");
      return { status: 200, data: { ok: true, result: { chat: { id: 1053542526 } } } };
    },
  });
  assert.equal(result, "sent");
  assert.equal(acks, 2);
  assert.equal(sends, 1);
});

test("classifies Telegram retry, timeout, permanent errors and photo fallback", async () => {
  const job = { chatId: "1053542526", messageId: "message", dialogId: "dialog", lease: "lease",
    part: { text: "Дом", photo: "/images/house.webp" } };
  for (const [status, response, expected, retryAfter] of [
    [429, { parameters: { retry_after: 15 } }, "retry", 15],
    [503, {}, "retry", undefined],
    [null, {}, "retry", undefined],
    [403, {}, "failed", undefined],
    [400, {}, "photo_rejected", undefined],
  ]) {
    const result = await deliverGuest({ origin: "https://site.example", guest: { delivery: "test" } }, {
      site: async (operation, _key, body) => {
        if (operation === "claim") return { status: 200, data: { job } };
        if (operation === "start") return { status: 200, data: { job } };
        assert.equal(body.result, expected);
        assert.equal(body.retryAfter, retryAfter);
        return { status: 200, data: {} };
      },
      telegram: async () => {
        if (status === null) throw new Error("timeout");
        return { status, data: response };
      },
    });
    assert.equal(result, expected);
  }
});

test("does not deliver a reservation invalidated before sending", async () => {
  const result = await deliverGuest({ guest: { delivery: "test" } }, {
    site: async operation => operation === "claim" ? { status: 200, data: { job: { lease: "reservation" } } }
      : { status: 409, data: { error: "stale_delivery" } },
    telegram: () => assert.fail("Cancelled deliveries cannot call Telegram"),
  });
  assert.equal(result, "cancelled");
});
