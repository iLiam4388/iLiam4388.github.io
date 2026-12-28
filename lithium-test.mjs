export function bindLithiumTest(dialog, {read, save, currentUid}) {
  const later = dialog.querySelector('[data-lithium-later]');
  const open = dialog.querySelector('[data-lithium-open]');
  const dismiss = dialog.querySelector('[data-lithium-dismiss]');
  const status = dialog.querySelector('[data-lithium-status]');
  const seen = new Set();
  let generation = 0;
  let activeUid;

  function reset() {
    generation++;
    activeUid = undefined;
    if (dialog.open) dialog.close();
    dismiss.disabled = false;
    status.textContent = '';
  }

  function hide() {
    if (activeUid) seen.add(activeUid);
    reset();
  }

  later.addEventListener('click', hide);
  open.addEventListener('click', hide);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    hide();
  });
  dismiss.addEventListener('click', async () => {
    const uid = activeUid;
    const ticket = generation;
    if (!uid || uid !== currentUid() || dismiss.disabled) return;
    dismiss.disabled = true;
    status.textContent = 'Saving to your iLiam account…';
    try {
      await save(uid);
      if (ticket === generation && uid === currentUid()) hide();
    } catch {
      if (ticket === generation && uid === currentUid()) {
        dismiss.disabled = false;
        status.textContent = 'Could not save. Try again, or choose Later.';
      }
    }
  });

  return {reset, async showFor(uid, {after = true, replay = false} = {}) {
    if (!uid || uid !== currentUid() || (!replay && seen.has(uid)) || activeUid === uid) return;
    const ticket = ++generation;
    let dismissed, proceed;
    try {
      // Read the preference during the first preview, but never open over it.
      [dismissed, proceed] = await Promise.all([replay ? false : read(uid), after]);
    } catch {
      // Don't show it if the account preference can't be confirmed.
      return;
    }
    if (!proceed || dismissed || ticket !== generation || uid !== currentUid() || (!replay && seen.has(uid))) return;
    activeUid = uid;
    dialog.showModal();
  }};
}
