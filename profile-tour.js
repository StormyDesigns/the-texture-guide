const mobile = matchMedia('(max-width: 700px)');
for (const frame of document.querySelectorAll('.demo-window iframe')) {
  const width = Number(frame.dataset.width);
  const height = Number(frame.dataset.height);
  const windowBox = frame.parentElement;
  let renderedWidth;

  function resize() {
    if (mobile.matches !== Boolean(frame.closest('.mobile-screens'))) {
      frame.removeAttribute('src');
      renderedWidth = undefined;
      return;
    }
    if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
    const available = windowBox.clientWidth;
    if (!available || (available === renderedWidth)) return;
    renderedWidth = available;
    const scale = Math.min(1, available / width);
    frame.style.maxWidth = 'none';
    frame.style.width = width + 'px';
    frame.style.height = height + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    windowBox.style.height = Math.ceil(height * scale) + 2 + 'px';
  }

  resize();
  new ResizeObserver(resize).observe(windowBox);
  mobile.addEventListener('change', resize);
}
