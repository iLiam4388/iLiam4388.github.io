import {bindLithiumTest} from './lithium-test.mjs?v=2';
import {createTour} from './media-tour.mjs?v=1';

const dialog = document.querySelector('#media-preview');
const lithiumDialog = document.querySelector('#lithium-test');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const toggle = dialog.querySelector('[data-preview-toggle]');
const status = dialog.querySelector('[data-lithium-status]');
const optedOut = 'iliam.media.hidden';
const hash = '#liams-media';
let manual = false;
let account;
let finishMedia;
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
  shown = true;
  status.textContent = '';
  dialog.showModal();
  elapsed = 0;
  tour = createTour(dialog.querySelector('canvas'), dialog.querySelector('img'));
  tour.draw(0);
  toggle.hidden = false;
  play(!reduced.matches);
  return new Promise(resolve => { finishMedia = resolve; });
}

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// Guests can explicitly replay the tour, but have no account preference to save.
const guest = Symbol('guest');
const currentUid = () => account ? account.currentUid() : guest;
const lithium = bindLithiumTest(lithiumDialog, {
  currentUid,
  read: uid => account.read(uid),
  save: uid => account.save(uid)
});

function showLithium(options) {
  const uid = currentUid();
  lithiumDialog.querySelector('[data-lithium-dismiss]').hidden = uid === guest;
  return lithium.showFor(uid, options);
}

async function byLink() {
  if (location.hash !== hash) {
    if (manual && dialog.open) closeMedia(false);
    return;
  }
  if (dialog.open) return;
  manual = true;
  lithium.reset();
  // Use the account available at close, even if sign-in finished during playback.
  if (await openMedia()) await showLithium({replay: true});
}

export function showPreview(uid, profile) {
  if (!uid || profile.currentUid() !== uid) return;
  account = profile;
  if (shown) return;
  shown = true;
  const after = read(optedOut) === 'yes' ? true : openMedia();
  return showLithium({after});
}

export function resetPreview() {
  if (!manual && dialog.open) closeMedia(false);
  if (account) lithium.reset();
  account = undefined;
}

function closeMedia(proceed = true) {
  play(false);
  tour = undefined;
  if (location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
  manual = false;
  dialog.close();
  finishMedia?.(proceed);
  finishMedia = undefined;
}

dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeMedia();
});

for (const action of ['later', 'close', 'open']) {
  dialog.querySelector('[data-lithium-' + action + ']').addEventListener('click', () => closeMedia());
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
