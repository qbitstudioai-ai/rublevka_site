import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import * as auth from "./miniapp-auth";

const keys = generateKeyPairSync("ed25519");
const time = 1796200000;
const bot = "12345678";
function launch(user: object = { id: 12345678901 }, issued = time) {
  const data = new URLSearchParams({ user: JSON.stringify(user), auth_date: String(issued) });
  const canonical = [...data].sort().map(([key, value]) => key + "=" + value).join("\n");
  data.set("signature", sign(null, Buffer.from(bot + ":WebAppData\n" + canonical), keys.privateKey).toString("base64url"));
  data.set("hash", "0".repeat(64));
  return data;
}

test("Telegram signature binds identity to this bot and survives query reordering", () => {
  const valid = launch();
  const check = () => auth.verifyMiniAppLaunch(valid.toString(), bot, time, keys.publicKey);
  const result = check();
  assert.equal(result.userId, "12345678901");
  valid.sort();
  valid.set("hash", "a".repeat(64));
  assert.equal(check().proof, result.proof);
  assert.throws(() => auth.verifyMiniAppLaunch(valid.toString(), "87654321", time, keys.publicKey));
  valid.set("user", '{"id":12345}');
  assert.throws(check);
});

test("invalid identity, future or stale timestamp and duplicate fields are rejected", () => {
  for (const data of [launch({ id: 2 ** 52 }), launch({ id: 10, is_bot: true }), launch({ id: "10" }),
    launch({ id: 10 }, time - 1801), launch({ id: 10 }, time + 31)]) {
    assert.throws(() => auth.verifyMiniAppLaunch(data.toString(), bot, time, keys.publicKey));
  }
  const duplicate = launch();
  duplicate.append("user", '{"id":321}');
  assert.throws(() => auth.verifyMiniAppLaunch(duplicate.toString(), bot, time, keys.publicKey));
});
