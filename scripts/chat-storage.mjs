import { deflateSync, inflateSync } from "node:zlib";

const day = 86400000;
export const idleMs = 5 * day;
const millis = (stamp) => stamp?.toMillis?.() || 0;

function smaller(bytes, overhead) {
  if (bytes.length < 12) return;
  const result = deflateSync(bytes);
  if (result.length + overhead >= bytes.length) return;
  if (!inflateSync(result, { maxOutputLength: bytes.length }).equals(bytes))
    throw Error("Lossless verification failed");
  return result;
}

// z is a server-only Firestore byte field. Client-created messages cannot set it.
// Keep the empty text field for existing preview readers. Reserve more bytes than
// the new field name requires, including for individual image entries.
export function compactFields(data) {
  const patch = {};
  let saved = 0;
  if (!data.z && typeof data.text === "string" && data.text.length <= 24000) {
    const input = Buffer.from(data.text);
    const z = smaller(input, 8);
    if (z && input.toString("utf8") === data.text) {
      patch.text = "";
      patch.z = z;
      saved += input.length - z.length - 8;
    }
  }
  if (Array.isArray(data.images)) {
    let changed = false;
    const images = data.images.map((image) => {
      if (
        image.z ||
        !Buffer.isBuffer(image.bytes) ||
        image.bytes.length > 786432
      )
        return image;
      const z = smaller(image.bytes, 8);
      if (!z) return image;
      const { bytes, ...metadata } = image;
      changed = true;
      saved += bytes.length - z.length - 8;
      return { ...metadata, z };
    });
    if (changed) patch.images = images;
  }
  return { patch, saved };
}

export function eligible(latest, now) {
  const last = millis(latest?.createdAt);
  return last > 0 && last <= now - idleMs;
}

export async function compactRoom(db, ref, now, limit) {
  const ordered = ref.orderBy("createdAt", "desc");
  const head = ordered.select("createdAt").limit(1);
  const latest = (await head.get()).docs[0];
  if (!eligible(latest?.data(), now)) return 0;
  let after = null,
    saved = 0;
  // Recheck the latest message in every transaction. A new send cancels
  // remaining work. Small pages keep even full-sized image messages bounded.
  for (let left = limit; left > 0; left -= 6) {
    const count = Math.min(6, left);
    const page = await db.runTransaction(async (tx) => {
      const top = (await tx.get(head)).docs[0];
      if (!top || top.id !== latest.id || !eligible(top.data(), now)) return;
      const { docs } = await tx.get(
        (after ? ordered.startAfter(after) : ordered).limit(count),
      );
      let delta = 0;
      for (const doc of docs) {
        const { patch, saved } = compactFields(doc.data());
        if (saved) {
          tx.update(doc.ref, patch);
          delta += saved;
        }
      }
      return { last: docs.at(-1), size: docs.length, delta };
    });
    if (!page) break;
    saved += page.delta;
    if (page.size < count) break;
    after = page.last;
  }
  return saved;
}

export function ended(room, now) {
  const updated = millis(room.updateTime);
  return (
    room.data()?.status === "ended" && updated > 0 && updated <= now - 300000
  );
}
export function keepInvitation(member, now) {
  return (
    member.status === "ringing" &&
    (!millis(member.updatedAt) || millis(member.updatedAt) > now - 30 * day)
  );
}

// Terminal status cannot be reopened by clients. Delete only known signaling
// subcollections, children first. Stop at the write budget and resume later.
async function clearCollection(db, ref, budget) {
  while (budget.left > 0) {
    const size = Math.min(100, budget.left);
    const { docs } = await ref.select().limit(size).get();
    if (!docs.length) return true;
    const batch = db.batch();
    for (const doc of docs)
      batch.delete(doc.ref, { lastUpdateTime: doc.updateTime });
    await batch.commit();
    budget.left -= docs.length;
    if (docs.length < size) return true;
  }
  return false;
}

export async function clearCall(db, room, group, now, budget) {
  if (!ended(room, now)) return;
  const ref = room.ref;
  if (group) {
    const links = await ref.collection("connections").select().limit(20).get();
    for (const link of links.docs) {
      for (const name of ["aCandidates", "bCandidates"])
        if (!(await clearCollection(db, link.ref.collection(name), budget)))
          return;
      if (budget.left < 1) return;
      await link.ref.delete({ lastUpdateTime: link.updateTime });
      budget.left--;
    }
    if (links.docs.length === 20) return;
  } else {
    for (const name of ["callerCandidates", "calleeCandidates"])
      if (!(await clearCollection(db, ref.collection(name), budget))) return;
  }
  const members = group ? (await ref.collection("members").get()).docs : [];
  const discard = members.filter((doc) => !keepInvitation(doc.data(), now));
  const keepRoom = discard.length !== members.length;
  const cost = discard.length + (keepRoom ? 0 : 1);
  if (!cost || budget.left < cost) return;
  const batch = db.batch();
  for (const m of discard)
    batch.delete(m.ref, { lastUpdateTime: m.updateTime });
  if (!keepRoom) batch.delete(ref, { lastUpdateTime: room.updateTime });
  await batch.commit();
  budget.left -= cost;
}

export async function maintainChatStorage(
  db,
  documentId,
  limitFor,
  publicLimit,
  now = Date.now(),
) {
  // Admin-only cursors contain no message content, recipient lists or media.
  const state = db.doc("_maintenance/chatStorageV1");
  const prev = (await state.get()).data() || {};
  const next = {};
  const budget = { left: 300 };
  for (const key of ["calls", "groupCalls"]) {
    if (!budget.left) break;
    let q = db
      .collection(key)
      .where("status", "==", "ended")
      .orderBy(documentId)
      .select("status");
    if (prev[key]) q = q.startAfter(prev[key]);
    const { docs } = await q.limit(10).get();
    for (const room of docs) {
      await clearCall(db, room, key === "groupCalls", now, budget);
      next[key] = room.id;
      if (!budget.left) break;
    }
    if (docs.length < 10 && budget.left) next[key] = null;
  }
  let saved = 0;
  if (!prev.finished || now - prev.finished >= day) {
    if (!prev.chat)
      saved += await compactRoom(
        db,
        db.collection("publicChatMessages"),
        now,
        publicLimit,
      );
    let chats = db
      .collection("chats")
      .orderBy(documentId)
      .select("kind", "deleting");
    if (prev.chat) chats = chats.startAfter(prev.chat);
    const { docs } = await chats.limit(10).get();
    for (const chat of docs) {
      if (chat.data().deleting) continue;
      saved += await compactRoom(
        db,
        chat.ref.collection("messages"),
        now,
        limitFor(chat.data().kind),
      );
    }
    next.chat = docs.length === 10 ? docs.at(-1).id : null;
    if (!next.chat) next.finished = now;
  }
  if (Object.keys(next).some((k) => next[k] !== prev[k]))
    await state.set(next, { merge: true });
  return { saved, removed: 300 - budget.left };
}
