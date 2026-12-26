import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  compactFields,
  compactRoom,
  clearCall,
  idleMs,
  keepInvitation,
} from "../scripts/chat-storage.mjs";
import { readMessage } from "../community-chat-storage.mjs";

const now = 1900000000000;
const stamp = (value) => ({ toMillis: () => value });
const bytes = (z) => ({ toUint8Array: () => Uint8Array.from(z) });

test("FireStore compression skips incompressible text and images and preserves stored image bytes", async () => {
  const noise = randomBytes(2000);
  assert.equal(
    compactFields({ text: "hey", images: [{ bytes: noise }] }).saved,
    0,
  );
  const data = {
    text: "words ".repeat(100),
    images: [
      { id: "first", bytes: Buffer.alloc(3072, 3), mime: "image/png" },
      { id: "second", bytes: noise },
    ],
  };
  const { patch, saved } = compactFields(data);
  assert.ok(saved > 0);
  assert.equal(patch.images[1], data.images[1]);
  assert.equal(patch.images[0].bytes, undefined);
  assert.equal(compactFields(patch).saved, 0);
  const decoded = await readMessage({
    ...patch,
    z: bytes(patch.z),
    images: [
      { ...patch.images[0], z: bytes(patch.images[0].z) },
      patch.images[1],
    ],
  });
  assert.equal(decoded.text, data.text);
  assert.deepEqual(
    Buffer.from(decoded.images[0].bytes.toUint8Array()),
    data.images[0].bytes,
  );
  assert.equal(decoded.images[0].mime, "image/png");
});

test("the newest message controls eligibility, and a concurrent send stops processing", async () => {
  const writes = [];
  let time = now - idleMs + 1,
    changed = false;
  const top = (id) => ({
    id,
    ref: id,
    data: () => ({ createdAt: stamp(time), text: "saved ".repeat(80) }),
  });
  const head = {
    limit() {
      return this;
    },
    get: async () => ({ docs: [top("a")] }),
  };
  const ref = {
    orderBy() {
      return this;
    },
    select: () => head,
    limit() {
      return this;
    },
  };
  const db = {
    runTransaction: (f) =>
      f({
        get: async (q) => ({
          docs:
            q === head ? [top(changed ? "new" : "a")] : [top("a"), top("b")],
        }),
        update: (id, patch) => writes.push({ id, patch }),
      }),
  };
  await compactRoom(db, ref, now, 100);
  assert.equal(writes.length, 0);
  time--;
  changed = true;
  await compactRoom(db, ref, now, 100);
  assert.equal(writes.length, 0);
  changed = false;
  assert.ok((await compactRoom(db, ref, now, 100)) > 0);
  assert.deepEqual(
    writes.map((x) => x.id),
    ["a", "b"],
  );
});

test("only terminal calls are cleaned up, and callback records outlive signaling", async () => {
  const removed = [];
  const db = {
    batch: () => ({
      delete: (ref) => removed.push(ref.name),
      commit: async () => {},
    }),
  };
  const row = (name, data, children = {}) => ({
    id: name,
    data: () => data,
    updateTime: stamp(now - 600000),
    ref: {
      name,
      delete: async () => removed.push(name),
      collection: (key) => ({
        select() {
          return this;
        },
        limit() {
          return this;
        },
        get: async () => ({ docs: children[key] || [] }),
      }),
    },
  });
  const missed = { status: "ringing", updatedAt: stamp(now - 600000) };
  const group = {
    connections: [row("link", {}, { aCandidates: [row("ice", {})] })],
    members: [row("host", { status: "accepted" }), row("invited", missed)],
  };
  const budget = { left: 30 };
  for (const status of ["open", "ringing", "accepted", "declined"])
    await clearCall(db, row("room", { status }, group), true, now, budget);
  await clearCall(
    db,
    { ...row("recent", { status: "ended" }), updateTime: stamp(now - 1000) },
    false,
    now,
    budget,
  );
  assert.deepEqual(removed, []);
  await clearCall(
    db,
    row("room", { status: "ended" }, group),
    true,
    now,
    budget,
  );
  assert.deepEqual(removed, ["ice", "link", "host"]);
  assert.equal(keepInvitation(missed, now + 30 * 86400000), false);
  await clearCall(
    db,
    row(
      "direct",
      { status: "ended" },
      { callerCandidates: [row("signal", {})] },
    ),
    false,
    now,
    budget,
  );
  assert.deepEqual(removed.slice(-2), ["signal", "direct"]);
  await clearCall(
    db,
    row("expired", { status: "ended" }, { members: [row("missed", missed)] }),
    true,
    now + 30 * 86400000,
    budget,
  );
  assert.deepEqual(removed.slice(-2), ["missed", "expired"]);
});
