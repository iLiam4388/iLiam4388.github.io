import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { readMessage, readMessages } from "../community-chat-storage.mjs";
const bytes = (buffer) => ({ toUint8Array: () => Uint8Array.from(buffer) });

test("old messages, compressed chat, replies and image data remain readable", async () => {
  const text = "\ufeff" + String.fromCodePoint(0x1f60a).repeat(1000);
  const raw = Buffer.alloc(786432, 51);
  const replyTo = { uid: "user", id: "older", text: "hello" };
  const packed = {
    text: "",
    z: bytes(deflateSync(text)),
    replyTo,
    images: [{ id: "i", mime: "image/png", z: bytes(deflateSync(raw)) }],
  };
  const snap = {
    docs: [
      { id: "new", data: () => packed },
      { id: "old", data: () => ({ text: "older" }) },
    ],
  };
  const rows = await readMessages(snap, () => true);
  assert.equal(rows[0].text, "older");
  assert.equal(rows[1].text, text);
  assert.equal(rows[1].replyTo, replyTo);
  assert.deepEqual(Buffer.from(rows[1].images[0].bytes.toUint8Array()), raw);
  let stale = false;
  const loading = readMessages(snap, () => !stale);
  stale = true;
  assert.equal(await loading, undefined);
});

test("damaged or oversized payloads cannot hide other messages", async () => {
  const data = await readMessage({
    z: bytes(Buffer.from("invalid")),
    images: [{ z: bytes(deflateSync(Buffer.alloc(786433))) }],
  });
  assert.match(data.text, /Cannot read/);
  assert.deepEqual(data.images, []);
});
