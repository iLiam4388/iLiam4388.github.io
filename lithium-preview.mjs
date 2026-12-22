const dialog = document.querySelector('#lithium-test');
const art = dialog.querySelector('.lithium-test-art');
const toggle = dialog.querySelector('[data-preview-toggle]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let movie;

function setPlaying(play) {
  movie?.remove();
  movie = undefined;
  if (play) {
    const preview = new Image();
    preview.alt = '';
    preview.addEventListener('error', () => {
      if (preview === movie) setPlaying(false);
    });
    preview.src = 'images/liam-lithium-preview.webp';
    art.append(preview);
    movie = preview;
  }
  toggle.toggleAttribute('data-playing', play);
  toggle.title = play ? 'Stop preview' : 'Play preview';
  toggle.setAttribute('aria-label', toggle.title);
}

function sync() {
  setPlaying(dialog.open && !reduced.matches && !navigator.connection?.saveData);
}

// Use the same temporary dismissal behavior as Later, including the session marker.
dialog.querySelector('[data-lithium-close]').addEventListener('click', () => {
  dialog.querySelector('[data-lithium-later]').click();
});
toggle.addEventListener('click', () => setPlaying(!movie));
toggle.hidden = false;
reduced.addEventListener('change', sync);
new MutationObserver(sync).observe(dialog, {attributes: true, attributeFilter: ['open']});
sync();
