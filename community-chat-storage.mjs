// Only the trusted retention job can write z fields. Plain messages remain valid.
async function expand(value, limit) {
  const input = value.toUint8Array();
  if (!input.length || input.length > limit) throw Error("Invalid compressed size");
  const reader = new Blob([input]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw Error("Invalid expanded size");
    }
    chunks.push(value);
  }
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk,offset);
    offset += chunk.length;
  }
  return output;
}

export async function readMessage(data) {
  const result = {...data};
  if (data.z) {
    try {
      const raw = await expand(data.z,96000);
      const text = new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(raw);
      if (text.length > 24000) throw Error("Invalid message size");
      result.text = text;
    } catch {
      result.text = "[Cannot read this compressed message. Update your browser and reload.]";
    }
    delete result.z;
  }
  if (Array.isArray(data.images)) {
    result.images = [];
    for (const image of data.images) {
      if (!image.z) {result.images.push(image);continue;}
      try {
        const bytes = await expand(image.z,786432);
        result.images.push({id:image.id,mime:image.mime,bytes:{toUint8Array:()=>bytes}});
      } catch { /* The existing image viewer shows a missing image without hiding the text. */ }
    }
  }
  return result;
}

// Bound parallel decompression and discard stale snapshots on account/chat switches.
export async function readMessages(snap, current) {
  const rows=[];
  const docs=snap.docs.slice().reverse();
  for (let i=0; i<docs.length; i+=4) {
    if (!current()) return;
    const batch=await Promise.all(docs.slice(i,i+4).map(async d=>({...await readMessage(d.data()),id:d.id})));
    rows.push(...batch);
  }
  if (current()) return rows;
}
