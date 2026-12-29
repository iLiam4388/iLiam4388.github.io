// Keep the directory available even while the visitor's wallet is loading.
const styles = document.createElement('link');
styles.rel = 'stylesheet';
styles.href = 'websites.css?v=1';
document.head.append(styles);

const sites = [
  ['Liam Lithium', 'Chat, call friends and share your screen.', 'images/liam-lithium-logo.svg', 'https://liamlithium.github.io/'],
  ['Liam’s Media', 'Watch videos, join live shows and vote in polls.', 'liams-media.svg', 'https://liams-media.liams-media-network.workers.dev/'],
  ['GCA', 'Play Grand City Adventures.', 'images/gca.svg', 'https://gcagame.github.io/']
];

const trigger = document.createElement('button');
trigger.type = 'button';
trigger.id = 'iliam-sites-button';
trigger.setAttribute('aria-haspopup', 'dialog');
trigger.setAttribute('aria-controls', 'iliam-sites');
trigger.innerHTML = `
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
    <circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/>
  </svg>My Websites`;

const menu = document.createElement('dialog');
menu.id = 'iliam-sites';
menu.setAttribute('aria-labelledby', 'iliam-sites-title');
menu.innerHTML = `
  <div class="sites-heading">
    <h2 id="iliam-sites-title">My other websites</h2>
    <button type="button" aria-label="Close websites">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5"/></svg>
    </button>
  </div>
  ${sites.map(([name, description, image, url]) => `
    <a href="${url}" target="_blank" rel="noopener noreferrer">
      <img src="${image}" width="48" height="48" alt="">
      <span><strong>${name}</strong>${description}</span>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 19 19 5M6 5h13v13"/></svg>
    </a>`).join('')}
  <p>Links open in a new tab.</p>`;

trigger.addEventListener('click', () => menu.showModal());
menu.querySelector('button').addEventListener('click', () => menu.close());
menu.addEventListener('click', event => {
  if (event.target !== menu) return;
  const box = menu.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) menu.close();
});
document.body.append(trigger, menu);
