import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

test("delivers formatted private cards with the same Mini App keyboard on photo and text fallback", async () => {
  const text = "🌿 Дом <b>&</b>\n\nОписание";
  const job = { chatId: "1053542526", messageId: "message", dialogId: "dialog", lease: "lease",
    part: { text, photo: "/images/house.webp", url: "/prozhivanie", titleLength: 15, actions: [
      { kind: "details", path: "/miniapp/prozhivanie?room=cottage" },
      { kind: "dates", path: "/miniapp/bronirovanie?room=cottage" },
      { kind: "map", path: "https://elsewhere.example/miniapp/karta" },
    ] } };
  for (const withPhoto of [true, false]) {
    const calls = [];
    const result = await deliverGuest({ origin: "https://site.example", guest: { delivery: "test" } }, {
      site: async operation => operation === "ack" ? { status: 200, data: {} }
        : { status: 200, data: { job: { ...job, part: { ...job.part, photo: withPhoto ? job.part.photo : undefined } } } },
      telegram: async (method, body) => {
        calls.push({ method, body });
        return { status: 200, data: { ok: true, result: { chat: { id: 1053542526 } } } };
      },
    });
    assert.equal(result, "sent");
    assert.equal(calls.length, 1);
    const [{ method, body }] = calls;
    assert.equal(method, withPhoto ? "sendPhoto" : "sendMessage");
    assert.equal(body[withPhoto ? "caption" : "text"], text);
    assert.deepEqual(body[withPhoto ? "caption_entities" : "entities"], [{ type: "bold", offset: 0, length: 15 }]);
    assert.equal(body.parse_mode, undefined);
    assert.deepEqual(body.reply_markup.inline_keyboard, [[
      { text: "Подробнее", web_app: { url: "https://site.example/miniapp/prozhivanie?room=cottage" } },
      { text: "Выбрать даты", web_app: { url: "https://site.example/miniapp/bronirovanie?room=cottage" } },
    ]]);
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

test("admin delivery authorizes each recipient, signs topic lookup, and records Telegram outcomes across restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rublevka-admin-notify-"));
  const admin = "1053542526";
  const observer = "2053542526";
  const token = "n".repeat(64);
  const env = { ...fake, TRANSPORT_ADMIN_TOKEN: token, TRANSPORT_ADMIN_RECIPIENTS: admin + ":manage," + observer + ":notify",
    TRANSPORT_ADMIN_RECEIPTS_PATH: join(dir, "receipts.sqlite") };
  const dialogId = "5985a9bd-37dd-46d1-acdf-66804631cee3";
  const input = { notificationId: "39c33776-0144-5e18-ab24-26f0ea647eff", dialogId, type: "consultation",
    version: 3, recipientIds: [admin, observer], text: "Уточнить время заезда", actions: ["takeover"] };
  const sent = [];
  let lookups = 0;
  const upstream = async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.endsWith("/sendMessage") && body.chat_id === fake.RUBLEVKA_TELEGRAM_GROUP_ID) {
      assert.equal(body.reply_markup.inline_keyboard[0][0].callback_data, "takeover:" + dialogId);
      return Response.json({ ok: true });
    }
    if (url === fake.RUBLEVKA_SITE_ORIGIN + "/api/assistant/v1/dialog/state") {
      lookups++;
      const signature = options.headers["X-Assistant-Signature"];
      assert.equal(signature, createHmac("sha256", fake.ASSISTANT_OPERATOR_KEY)
        .update(options.headers["X-Assistant-Timestamp"] + "." + options.body).digest("hex"));
      assert.deepEqual(body, { dialogId });
      return Response.json({ dialogId, version: 3, status: "active", telegramTopic: "1729" });
    }
    assert.ok(url.endsWith("/sendMessage"));
    sent.push(body);
    if (String(body.chat_id) === observer)
      return Response.json({ ok: false, error_code: 429, parameters: { retry_after: 12 }, description: "private details" }, { status: 429 });
    return Response.json({ ok: true, result: { chat: { id: body.chat_id }, message_id: 48 } });
  };
  async function serve(callback, config = env, fetcher = upstream) {
    const server = createTransport(config, fetcher);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    async function dispatch(payload, key = token, path = "/v1/admin/notifications") {
      const response = await fetch(`http://127.0.0.1:${server.address().port}` + path, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify(payload),
      });
      return [response.status, await response.json()];
    }
    try { await callback(dispatch); }
    finally { server.close(); await once(server, "close"); }
  }
  try {
    await serve(async dispatch => {
      assert.equal((await dispatch(input, fake.TRANSPORT_OPERATOR_TOKEN))[0], 401);
      for (const path of ["/v1/site/operator/dialog/state", "/v1/guest/settings", "/v1/telegram/sendMessage"])
        assert.equal((await dispatch({}, token, path))[0], 401);
      assert.equal((await dispatch({ ...input, recipientIds: [admin, "3053542526"] }))[0], 403);
      assert.equal((await dispatch({ ...input, topicUrl: "https://example.com" }))[0], 400);
      const groupMessage = { chat_id: fake.RUBLEVKA_TELEGRAM_GROUP_ID, message_thread_id: 1729, text: "Служебное зеркало",
        reply_markup: { inline_keyboard: [[{ text: "Перехватить", callback_data: "takeover:" + dialogId }]] } };
      assert.equal((await dispatch(groupMessage, fake.TRANSPORT_TELEGRAM_TOKEN, "/v1/telegram/sendMessage"))[0], 200);
      assert.equal((await dispatch({ ...groupMessage, chat_id: admin }, fake.TRANSPORT_TELEGRAM_TOKEN, "/v1/telegram/sendMessage"))[0], 400);
      assert.equal(lookups, 0);
      assert.equal((await dispatch({ ...input, version: 2 }))[0], 409);
      const result = await dispatch(input);
      assert.deepEqual(result, [200, { notificationId: input.notificationId, duplicate: false, results: [
        { recipientId: admin, status: "sent", messageId: 48 },
        { recipientId: observer, status: "failed", error: "telegram_rejected", telegramCode: 429, retryAfter: 12 },
      ] }]);
      assert.deepEqual(sent[0].reply_markup.inline_keyboard, [
        [{ text: "Открыть тему", url: "https://t.me/c/5677115207/1729" }],
        [{ text: "Перехватить", callback_data: "admin:takeover:" + dialogId + ":3" }],
      ]);
      assert.equal(sent[1].reply_markup.inline_keyboard.length, 1);
      assert.equal((await dispatch({ ...input, text: "Недопустимая замена" }))[0], 409);
    });
    await serve(async dispatch => {
      const [status, response] = await dispatch(input);
      assert.equal(status, 200);
      assert.equal(response.duplicate, true);
      assert.equal(response.results[0].messageId, 48);
      assert.equal(sent.length, 2);
      assert.equal(lookups, 2);
      const reply = { ...input, notificationId: "32122799-362f-4b65-b43d-9a4cbff43ed0",
        type: "reply", actions: [], recipientIds: [admin], replyToMessageId: 48 };
      assert.equal((await dispatch(reply))[0], 200);
      assert.deepEqual(sent[2].reply_parameters, { message_id: 48, allow_sending_without_reply: false });
    });
    await serve(async dispatch => {
      const [status, response] = await dispatch(input);
      assert.equal(status, 200);
      assert.equal(response.duplicate, true);
      assert.equal(sent.length, 3);
    }, { ...env, ASSISTANT_OPERATOR_KEY: "r".repeat(64) }, () => assert.fail("A receipt does not depend on the site key"));
    const leadKey = "l".repeat(64);
    const lead = { ...input, type: "lead", recipientIds: [admin], leadId: "e18ab242-6f0e-447e-9fd6-1ecdf6680463",
      notificationId: "a1ddc6d1-1f12-4362-b966-c1f83e157443" };
    let approved = false;
    await serve(async dispatch => {
      assert.equal((await dispatch({ ...lead, leadId: undefined }))[0], 400);
      assert.equal((await dispatch({ ...lead, phone: "+12025550100" }))[0], 400);
      assert.equal((await dispatch({ ...lead, recipientIds: ["3053542526"] }))[0], 403);
      assert.equal((await dispatch(lead))[1].error, "lead_contact_required");
      assert.equal(sent.length, 3);
      approved = true;
      const [status, response] = await dispatch(lead);
      assert.equal(status, 200);
      assert.equal(response.results[0].status, "sent");
      assert.ok(sent.at(-1).text.endsWith("Контактный телефон: +12025550100"));
      assert.ok(!JSON.stringify(response).includes("12025550100"));
      assert.equal((await dispatch(lead))[1].duplicate, true);
      assert.equal(sent.length, 4);
      assert.equal((await dispatch(lead, fake.TRANSPORT_OPERATOR_TOKEN, "/v1/site/operator/lead/contact"))[0], 404);
      assert.equal((await dispatch({ leadId: lead.leadId, dialogId, version: 3 }, fake.TRANSPORT_OPERATOR_TOKEN,
        "/v1/site/operator/lead/status"))[0], 200);
    }, { ...env, ASSISTANT_LEAD_DELIVERY_KEY: leadKey }, async (url, options) => {
      if (url.endsWith("/lead/status")) {
        assert.equal(options.headers["X-Assistant-Signature"], createHmac("sha256", fake.ASSISTANT_OPERATOR_KEY)
          .update(options.headers["X-Assistant-Timestamp"] + "./api/assistant/v1/lead/status.").update(options.body).digest("hex"));
        return Response.json({ status: "approved" });
      }
      if (!url.endsWith("/lead/contact")) return upstream(url, options);
      assert.equal(options.headers["X-Assistant-Signature"], createHmac("sha256", leadKey)
        .update(options.headers["X-Assistant-Timestamp"] + "./api/assistant/v1/lead/contact.").update(options.body).digest("hex"));
      assert.deepEqual(JSON.parse(options.body), { dialogId, leadId: lead.leadId, version: 3, notificationId: lead.notificationId, text: lead.text });
      return approved ? Response.json({ phone: "+12025550100", text: lead.text })
        : Response.json({ error: "lead_not_approved" }, { status: 409 });
    });
    await serve(async dispatch => {
      assert.deepEqual(await dispatch(input), [404, { error: "route_not_found" }]);
    }, { ...env, TRANSPORT_ADMIN_RECIPIENTS: "" });
    let attempts = 0;
    await serve(async dispatch => {
      const notice = { ...input, notificationId: "cd67cf0a-62ef-4666-9789-844e117aeacd", recipientIds: [admin] };
      const results = await Promise.all([dispatch(notice), dispatch(notice)]);
      assert.equal(attempts, 1);
      assert.equal(results.filter(([status]) => status === 200).length, 1);
      assert.equal(results.filter(([status]) => status === 409).length, 1);
      assert.equal(results.find(([status]) => status === 200)[1].results[0].status, "unknown");
      assert.equal((await dispatch(notice))[1].results[0].status, "unknown");
    }, env, async (url, options) => {
      if (url.endsWith("/dialog/state")) return upstream(url, options);
      attempts++;
      await new Promise(resolve => setTimeout(resolve, 75));
      throw new Error("Telegram response lost");
    });
  } finally { await rm(dir, { recursive: true, force: true }); }
});
