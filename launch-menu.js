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
  const panel = document.createElement('div');
  panel.className = 'launch-menu-panel';
  panel.append(close, nav.cloneNode(true));
  drawer.append(panel);
  header.append(toggle);
  document.body.append(drawer);
  header.classList.add('has-launch-menu');

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let motion;
  let closing = false;

  function closeDrawer() {
    if (!drawer.open || closing) return;
    if (reduceMotion.matches || !panel.animate) {
      drawer.close();
      return;
    }
    closing = true;
    const from = getComputedStyle(panel).transform;
    motion?.cancel();
    motion = panel.animate([{transform: from}, {transform: 'translateX(100%)'}], {
      duration: 200, easing: 'ease-in', fill: 'forwards'
    });
    motion.onfinish = () => drawer.close();
  }

  toggle.addEventListener('click', () => {
    drawer.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    if (!reduceMotion.matches && panel.animate) {
      motion = panel.animate([{transform: 'translateX(100%)'}, {transform: 'translateX(0)'}], {
        duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)'
      });
    }
    close.focus();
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
    motion?.cancel();
    closing = false;
    toggle.setAttribute('aria-expanded', 'false');
    if (mobile.matches) toggle.focus();
  });
  mobile.addEventListener('change', () => {
    if (!mobile.matches && drawer.open) drawer.close();
  });
}
