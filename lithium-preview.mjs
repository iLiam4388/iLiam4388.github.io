const dialog = document.querySelector('#lithium-test');
const art = dialog.querySelector('.lithium-test-art');
const toggle = dialog.querySelector('[data-preview-toggle]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.createElement('canvas');
canvas.width = 832;
canvas.height = 468;
canvas.setAttribute('aria-hidden', 'true');
const ctx = canvas.getContext('2d');

// Native animated images can't resume from a paused frame. This preview was
// exported as opaque, non-disposing WebP patches with a full first frame.
// Decode one patch ahead rather than keeping hundreds of bitmaps in memory.
function parsePreview(buffer) {
  const view = new DataView(buffer);
  const u24 = i => view.getUint16(i, true) + 65536 * view.getUint8(i + 2);
  const frames = [];
  for (let i = 12; i + 8 <= buffer.byteLength;) {
    const size = view.getUint32(i + 4, true);
    if (view.getUint32(i) === 0x414e4d46) { // ANMF
      if (size < 24 || view.getUint8(i + 23) !== 2) throw Error('Unexpected WebP frame');
      const header = new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80]);
      new DataView(header.buffer).setUint32(4, size - 12, true);
      frames.push({
        x: 2 * u24(i + 8), y: 2 * u24(i + 11), duration: u24(i + 20),
        blob: new Blob([header, new Uint8Array(buffer, i + 24, size - 16)], {type: 'image/webp'})
      });
    }
    i += 8 + size + size % 2;
  }
  if (!frames.length) throw Error('No animation frames');
  return frames;
}

let playing = false, request, frames, next = 0, bitmap, decoding = false;
let due = 0, remaining = 0, timer, generation = 0;

function label() {
  toggle.toggleAttribute('data-playing', playing);
  toggle.title = playing ? 'Pause preview' : 'Play preview';
  toggle.setAttribute('aria-label', toggle.title);
}

function pause() {
  if (!playing) return;
  playing = false;
  remaining = Math.max(0, due - performance.now());
  clearTimeout(timer);
  label();
}

function reset() {
  pause();
  generation++;
  request?.abort();
  request = undefined;
  frames = undefined;
  bitmap?.close();
  bitmap = undefined;
  decoding = false;
  remaining = next = 0;
  canvas.remove();
}

async function advance() {
  if (!playing || decoding || !frames) return;
  const ticket = generation;
  const frame = frames[next];
  if (!bitmap) {
    decoding = true;
    try {
      const decoded = await createImageBitmap(frame.blob);
      if (ticket !== generation) return decoded.close();
      bitmap = decoded;
      decoding = false;
    } catch {
      if (ticket === generation) reset();
      return;
    }
  }
  if (!playing) return;
  const now = performance.now();
  if (due > now + 1) {
    timer = setTimeout(advance, due - now);
    return;
  }
  ctx.drawImage(bitmap, frame.x, frame.y);
  bitmap.close();
  bitmap = undefined;
  if (!canvas.isConnected) art.append(canvas);
  next = (next + 1) % frames.length;
  due = Math.max(now - 30, due) + frame.duration;
  void advance();
}

async function play() {
  if (playing || !dialog.open) return;
  playing = true;
  label();
  if (!frames) {
    if (request) return;
    const ticket = generation;
    request = new AbortController();
    try {
      const response = await fetch('images/liam-lithium-preview.webp', {signal: request.signal});
      if (!response.ok) throw Error('Preview unavailable');
      const data = await response.arrayBuffer();
      if (ticket !== generation) return;
      frames = parsePreview(data);
      request = undefined;
    } catch {
      if (ticket === generation) reset();
      return;
    }
  }
  due = performance.now() + remaining;
  void advance();
}

function sync() {
  if (!dialog.open) reset();
  else if (reduced.matches) pause();
  else void play();
}

dialog.querySelector('[data-lithium-close]').addEventListener('click', () => {
  dialog.querySelector('[data-lithium-later]').click();
});
toggle.addEventListener('click', () => playing ? pause() : play());
toggle.hidden = false;
reduced.addEventListener('change', sync);
new MutationObserver(sync).observe(dialog, {attributes: true, attributeFilter: ['open']});
sync();
