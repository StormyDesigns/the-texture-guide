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
  drawer.setAttribute('autofocus', '');
  drawer.setAttribute('aria-label', 'Site menu');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'launch-menu-close';
  close.setAttribute('aria-label', 'Close menu');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const panel = document.createElement('div');
  panel.className = 'launch-menu-panel';
  panel.append(close, nav.cloneNode(true));
  drawer.append(panel);
  header.append(toggle);
  document.body.append(drawer);
  header.classList.add('has-launch-menu');

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let openFrame;
  let closeTimer;

  function closeDrawer() {
    if (!drawer.open || closeTimer) return;
    cancelAnimationFrame(openFrame);
    if (reduceMotion.matches || !drawer.classList.contains('is-visible')) {
      drawer.close();
      return;
    }
    drawer.classList.remove('is-visible');
    closeTimer = setTimeout(() => drawer.close(), 500);
  }

  toggle.addEventListener('click', () => {
    drawer.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    if (reduceMotion.matches) {
      drawer.classList.add('is-visible');
      close.focus({preventScroll: true});
      return;
    }
    openFrame = requestAnimationFrame(() => {
      openFrame = requestAnimationFrame(() => drawer.classList.add('is-visible'));
    });
  });
  panel.addEventListener('transitionend', event => {
    if (event.target !== panel || event.propertyName !== 'transform') return;
    if (closeTimer) drawer.close();
    else if (drawer.open && document.activeElement === drawer) close.focus({preventScroll: true});
  });
  close.addEventListener('click', closeDrawer);
  drawer.addEventListener('click', event => {
    if (event.target === drawer) closeDrawer();
  });
  drawer.addEventListener('cancel', event => {
    event.preventDefault();
    closeDrawer();
  });
  drawer.addEventListener('close', () => {
    cancelAnimationFrame(openFrame);
    clearTimeout(closeTimer);
    closeTimer = undefined;
    drawer.classList.remove('is-visible');
    toggle.setAttribute('aria-expanded', 'false');
    if (mobile.matches) toggle.focus({preventScroll: true});
  });
  mobile.addEventListener('change', () => {
    if (!mobile.matches && drawer.open) drawer.close();
  });
}
