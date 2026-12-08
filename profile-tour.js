const mobile = matchMedia('(max-width: 700px)');
for (const frame of document.querySelectorAll('.demo-window iframe')) {
  const width = Number(frame.dataset.width);
  const height = Number(frame.dataset.height);
  const windowBox = frame.parentElement;
  const contentObserver = new ResizeObserver(resize);
  const dialogObserver = new MutationObserver(resize);

  function resize() {
    if (mobile.matches) {
      frame.removeAttribute('src');
      contentObserver.disconnect();
      dialogObserver.disconnect();
      return;
    }
    if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
    const available = windowBox.clientWidth;
    if (!available) return;
    const scale = Math.min(1, available / width);
    const document = frame.contentDocument;
    let visibleHeight = height;
    if (document?.querySelector('#page:not([hidden]) .profile-nav') && !document.querySelector('dialog[open]')) {
      visibleHeight = Math.min(height, Math.ceil(document.querySelector('main').getBoundingClientRect().bottom + frame.contentWindow.scrollY + 16));
    }
    frame.style.width = width + 'px';
    frame.style.height = visibleHeight + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    windowBox.style.height = Math.ceil(visibleHeight * scale) + 2 + 'px';
  }

  frame.addEventListener('load', () => {
    contentObserver.disconnect();
    dialogObserver.disconnect();
    const document = frame.contentDocument;
    const main = document?.querySelector('main');
    if (!mobile.matches && main) {
      contentObserver.observe(main);
      for (const dialog of document.querySelectorAll('dialog')) {
        dialogObserver.observe(dialog, {attributes: true, attributeFilter: ['open']});
      }
    }
    resize();
  });
  resize();
  new ResizeObserver(resize).observe(windowBox);
  mobile.addEventListener('change', resize);
}
