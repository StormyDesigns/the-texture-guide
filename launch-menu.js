const nav = document.querySelector('header > .launch-nav');

if (nav && typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal) {
  const header = nav.parentElement;
  const mobile = matchMedia('(max-width: 780px)');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'launch-menu-toggle';
  toggle.setAttribute('aria-label', 'Open menu');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'launch-menu');
  toggle.setAttribute('aria-haspopup', 'dialog');
  toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';

  const drawer = document.createElement('dialog');
  drawer.id = 'launch-menu';
  drawer.className = 'launch-menu-drawer';
  drawer.setAttribute('aria-label', 'Site menu');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'launch-menu-close';
  close.setAttribute('aria-label', 'Close menu');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  drawer.append(close, nav.cloneNode(true));
  header.append(toggle);
  document.body.append(drawer);
  header.classList.add('has-launch-menu');

  toggle.addEventListener('click', () => {
    drawer.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    close.focus();
  });
  close.addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', event => {
    if (event.target !== drawer) return;
    const {left, right, top, bottom} = drawer.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) drawer.close();
  });
  drawer.addEventListener('close', () => {
    toggle.setAttribute('aria-expanded', 'false');
    if (mobile.matches) toggle.focus();
  });
  mobile.addEventListener('change', () => {
    if (!mobile.matches && drawer.open) drawer.close();
  });
}
