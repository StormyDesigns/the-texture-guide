{
const menu = document.querySelector('#site-menu');
const drawer = document.querySelector('#mobile-menu');
menu.onclick = () => {
  drawer.showModal();
  menu.setAttribute('aria-expanded','true');
};
drawer.addEventListener('click', event => {
  if(event.target.closest('a'))drawer.close();
  if(event.target===drawer){
    const {left,right,top,bottom}=drawer.getBoundingClientRect();
    if(event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom)drawer.close();
  }
});
drawer.addEventListener('close', () => {
  menu.setAttribute('aria-expanded','false');
  menu.focus();
});
matchMedia('(min-width: 781px)').addEventListener('change',event=>{if(event.matches&&drawer.open)drawer.close()});
drawer.querySelector('[data-close]').addEventListener('click', () => drawer.close());
if (location.pathname.endsWith('/studio.html')) {
  const current = new URLSearchParams(location.search).has('login') ? 'studio.html?login=1' : 'studio.html';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'page');
  });
}
}
