import {createTour} from './media-tour.mjs?v=1';

const dialog = document.querySelector('#media-preview');
const lithiumDialog = document.querySelector('#lithium-test');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const toggle = dialog.querySelector('[data-preview-toggle]');
const status = dialog.querySelector('[data-lithium-status]');
const optedOut = 'iliam.media.hidden';
const hash = '#liams-media';
let manual = false;
let pendingLithium;
let shown = false;
let tour;
let playing = false;
let elapsed = 0;
let last;
let frame;

function tick(now) {
  if (last === undefined || now - last >= 1000 / 30 - 1) {
    if (last !== undefined) elapsed += now - last;
    last = now;
    tour.draw(elapsed / 1000);
  }
  frame = requestAnimationFrame(tick);
}

function play(value) {
  playing = value;
  toggle.toggleAttribute('data-playing', value);
  toggle.setAttribute('aria-label', value ? 'Pause preview' : 'Play preview');
  cancelAnimationFrame(frame);
  last = undefined;
  if (value && dialog.open && !document.hidden) frame = requestAnimationFrame(tick);
}

function openMedia() {
  if (dialog.open) return;
  shown = true;
  status.textContent = '';
  dialog.showModal();
  elapsed = 0;
  tour = createTour(dialog.querySelector('canvas'), dialog.querySelector('img'));
  tour.draw(0);
  toggle.hidden = false;
  play(!reduced.matches);
}

function byLink() {
  if (location.hash !== hash) {
    if (manual && dialog.open) closeMedia();
    return;
  }
  manual = true;
  pendingLithium?.reset();
  if (lithiumDialog?.open) lithiumDialog.querySelector('[data-lithium-later]').click();
  openMedia();
}

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// One automatic preview per visit. Lithium keeps its own account-level preference.
export async function showPreview(uid, lithium, currentUid) {
  if (shown || !uid || currentUid() !== uid) return;
  const lastPromo = 'iliam.lastPreview.' + uid;
  const hidden = read(optedOut) === 'yes';
  if (hidden || read(lastPromo) === 'media') {
    pendingLithium = lithium;
    await lithium?.showFor(uid);
    pendingLithium = undefined;
    if (shown || currentUid() !== uid) return;
    if (lithiumDialog?.open) {
      shown = true;
      try { localStorage.setItem(lastPromo, 'lithium'); } catch {}
      return;
    }
  }
  if (!hidden) {
    openMedia();
    try { localStorage.setItem(lastPromo, 'media'); } catch {}
  }
}

export function resetPreview() {
  if (!manual && dialog.open) closeMedia();
}

function closeMedia() {
  play(false);
  tour = undefined;
  if (location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
  manual = false;
  dialog.close();
}

dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeMedia();
});

for (const action of ['later', 'close', 'open']) {
  dialog.querySelector('[data-lithium-' + action + ']').addEventListener('click', closeMedia);
}
dialog.querySelector('[data-lithium-dismiss]').addEventListener('click', () => {
  try {
    localStorage.setItem(optedOut, 'yes');
    closeMedia();
  } catch {
    status.textContent = 'Couldn’t save this preference. Choose Later to close.';
  }
});
dialog.querySelector('img').addEventListener('load', () => tour?.draw(elapsed / 1000));
toggle.addEventListener('click', () => play(!playing));
reduced.addEventListener('change', () => play(!reduced.matches && dialog.open));
document.addEventListener('visibilitychange', () => play(playing));
window.addEventListener('hashchange', byLink);
byLink();
