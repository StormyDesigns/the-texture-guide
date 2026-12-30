const previewParams = new URLSearchParams(location.search);
const sampleMode = previewParams.has('launch-preview') || previewParams.get('profile-demo') === '1';
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]
));
const stylists = sampleMode ? [
  {id:'nia',name:'Nia Brooks',phone:'(323) 555-0142',area:'West Adams',service:'Curly cuts',otherServices:['Wash n go'],terms:'natural curls trim shape haircut',hair:['Natural hair'],price:'From $120',photos:['coils','side','back','wash'],prep:'New clients start with a consultation.',point:[34.032,-118.350]},
  {id:'jade',name:'Jade Ellis',area:'Inglewood',service:'Loc retwists',otherServices:['Braids'],terms:'locs maintenance loc retwist braiding box braids cornrows',hair:['Natural hair'],price:'From $95',photos:['locs','braids'],prep:'Arrive with your hair loose. Ask about wash options before booking.',point:[33.961,-118.354]},
  {id:'avery',name:'Avery Reed',area:'Mid-City',service:'Trims',otherServices:['Blow-out'],terms:'trim haircut shape blowout blow dry blow-dry',hair:['Relaxed hair','Permed hair','Color-treated or bleached hair'],price:'Ask for pricing',photos:[],prep:'Share your treatment history when requesting a consultation.',point:[34.049,-118.326]},
  {id:'imani',name:'Imani Carter',area:'West Adams',service:'Wig installs',terms:'wig lace front glueless installation',hair:['Natural hair','Relaxed hair'],price:'Ask for pricing',photos:[],prep:'Ask which wig types the stylist installs and whether braid-down is included.',point:[34.027,-118.332]},
  {id:'riley',name:'Riley Morgan',area:'Mid-City',service:'Extensions',terms:'hair extensions extension install tape ins',hair:['Natural hair','Color-treated or bleached hair'],price:'Ask for pricing',photos:[],prep:'Confirm the extension method and whether hair is included.',point:[34.053,-118.313]},
  {id:'taylor',name:'Taylor James',area:'Inglewood',service:'Weave installs',terms:'weave sew-in sew in install bundles leave out',hair:['Natural hair','Relaxed hair'],price:'Ask for pricing',photos:[],prep:'Confirm bundle requirements and whether wash and braid-down are included.',point:[33.970,-118.345]}
] : [];
const $ = selector => document.querySelector(selector);
const browse = $('#browse'), page = $('#page'), query = $('#query');
const searchHint=query.placeholder;
const compactSearch=matchMedia('(max-width: 1100px)');
function updateHint(){query.placeholder=compactSearch.matches?'Find a stylist':searchHint}
compactSearch.addEventListener('change',updateHint);
updateHint();
const groups = {service:'Service',area:'Area or neighborhood'};
const services = s => [s.service, ...(s.otherServices || [])].filter(Boolean);
const regions = {
  'The Valley':['North Hollywood','Studio City','Sherman Oaks','Van Nuys','Encino','Woodland Hills'],
  'West Los Angeles':['West LA','Sawtelle','Westwood','Palms','Mar Vista','Venice','Santa Monica','Culver City'],
  'East LA':['East Los Angeles','Boyle Heights','El Sereno'],
  'Central LA':['Mid-City','Koreatown','Hollywood','Fairfax'],
  'South LA':['West Adams','Leimert Park','Crenshaw','South Los Angeles'],
  'South Bay':['Inglewood','Hawthorne','Torrance','Redondo Beach'],
  'Downtown LA':['DTLA','Arts District','Little Tokyo'],
  'Northeast LA':['Highland Park','Eagle Rock','Glassell Park']
};
const regionFor = area => Object.keys(regions).find(region => regions[region].includes(area));
function filterChoices(){return {service:[...new Set(stylists.flatMap(categories))].sort((a,b)=>a.localeCompare(b)),area:[...new Set([...Object.keys(regions),...Object.values(regions).flat(),...stylists.map(s=>s.area)])].sort((a,b)=>a.localeCompare(b))};}
const read = key => {try{return JSON.parse(localStorage.getItem(key)) || []}catch{return []}};
const write = (key,value) => {try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
let saved = read('hair-guide-saved'), filters = {}, bounds, selected, map, layer, scroll = 0, listScroll = 0, toastTimer;
const wide = matchMedia('(min-width: 781px)');
let mobileView = 'list';
let view = wide.matches ? 'split' : mobileView;
const norm = value => value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Search the same service vocabulary used by the quick filters.
const aliases = {
  'Color':['coloring','hair color','highlights'],
  'Press & silk press':['press','silk press','silkpress','silk presses'],
  'Sew-in':['weave installs','sew in weave','sew in','sewin','sew ins','sewins','weaves'],
  'Loc retwists':['locs','locks','dreadlocks','retwist'],
  'Wash n go':['wash and go','wash go','washngo'],
  'Blow-out':['blowout','blow dry','blowdry'],
  'Curly cuts':['curly haircut','curl cut'],
  'Silk press':['silkpress','silk presses'],
  'Two-strand twists':['twists','two strand twist']
};
// Categories are for discovery. Profile menus retain the stylist's own wording.
const categoryNames = new Map();
for (const [label,values] of Object.entries(aliases)) {
  if (label === 'Silk press') continue;
  for (const value of [label,...values]) categoryNames.set(norm(value),label);
}
for (const [label,value] of quickServices) {
  if (!categoryNames.has(norm(value))) categoryNames.set(norm(value),value);
}
function category(value) {
  const key=norm(value);
  if (!key || /^(consultation required|required consultation|consultation needed)$/.test(key)) return '';
  if (/\b(color|coloring|highlights)\b/.test(key)) return 'Color';
  return categoryNames.get(key) || value.trim();
}
const categories = s => [...new Set(services(s).map(category).filter(Boolean))];
function priorityService(s) {
  if(filters.service) return filters.service;
  const words=norm(query.value).split(' ').filter(Boolean);
  if(!words.length) return '';
  return categories(s).find(label=>norm([label,...(Object.hasOwn(aliases,label)?aliases[label]:[])].join(' '))
    .split(' ').some(token=>words.some(w=>w.length>=2 && token.startsWith(w)))) || '';
}
function oneEdit(a,b){
  if(a===b)return true;
  if(a.length<5 || b.length<5 || Math.abs(a.length-b.length)>1)return false;
  let i=0;
  while(i<a.length && a[i]===b[i])i++;
  if(a.length!==b.length)return a.length>b.length ? a.slice(i+1)===b.slice(i) : b.slice(i+1)===a.slice(i);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}
function searchMatch(s){
  const words=norm(query.value).split(' ').filter(Boolean);
  const names=[...services(s),...categories(s)];
  const phrases=names.flatMap(name=>[name,...(Object.hasOwn(aliases,name)?aliases[name]:[])]);
  const haystack=norm([s.name,s.area,regionFor(s.area),...phrases,s.terms,...s.hair].join(' '));
  const tokens=haystack.split(' ');
  return words.every(word=>tokens.some(token=>token.startsWith(word)||oneEdit(word,token)));
}
function matches(s){
  return searchMatch(s) &&
    Object.entries(filters).every(([key,value])=>!value || (key==='service'?categories(s).includes(value):s.area===value||regionFor(s.area)===value)) &&
    (!bounds || (s.point && bounds.contains(s.point)));
}
const bookmarkIcon = '<svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4z"/></svg>';
function bookmarkLabel(s){
  return (saved.includes(s.id) ? 'Remove bookmark for ' : 'Bookmark ') + s.name;
}
function bookmark(s){
  return '<button class="bookmark" data-save="'+s.id+'" aria-label="'+escapeHTML(bookmarkLabel(s))+'" aria-pressed="'+saved.includes(s.id)+'">'+bookmarkIcon+'</button>';
}
if ($('#quick-services')) $('#quick-services').innerHTML = quickServices.map(([label, service]) =>
  '<button type="button" data-quick="'+service+'" aria-pressed="false">'+
  '<span>'+label+'</span></button>'
).join('');
const photoCatalog = {
  coils: {src:'/nia-coils.webp', service:'Curly cuts', caption:'Rounded coil cut · Front view'},
  side: {src:'/nia-side.webp', service:'Curly cuts', caption:'Coil shaping · Side view'},
  back: {src:'/nia-back.webp', service:'Curly cuts', caption:'Coil shaping · Back view'},
  locs: {src:'/locs.jpg', service:'Loc retwists', caption:'Loc retwist'},
  braids: {src:'/service-1.webp', service:'Braids', caption:'Braids · Style reference'},
  wash: {src:'/service-2.webp', service:'Wash n go', caption:'Wash n go · Style reference'}
};
const profileDemo = new URLSearchParams(location.search).get('profile-demo') === '1';
if (profileDemo) {
  document.documentElement.classList.add('embedded-preview');
  const sample = stylists.find(stylist => stylist.id === 'nia');
  sample.prep = 'New clients start with a short consultation. Tell me how you usually style your hair and what you’d like to change.';
  const portraits = [
    ['https://images.pexels.com/photos/9256011/pexels-photo-9256011.jpeg?auto=compress&cs=tinysrgb&w=600', 'Natural curls portrait'],
    ['https://images.pexels.com/photos/17464928/pexels-photo-17464928.jpeg?auto=compress&cs=tinysrgb&w=600', 'Natural hair outdoors'],
    ['https://images.pexels.com/photos/18920886/pexels-photo-18920886.jpeg?auto=compress&cs=tinysrgb&w=600', 'Natural hair close-up']
  ];
  photoCatalog.locs = {src:'https://images.pexels.com/photos/4972222/pexels-photo-4972222.jpeg?auto=compress&cs=tinysrgb&w=600', caption:'Illustrative loc style'};
  photoCatalog.braids = photoCatalog.locs;
  photoCatalog.wash = {src:'https://images.pexels.com/photos/14296197/pexels-photo-14296197.jpeg?auto=compress&cs=tinysrgb&w=600',caption:'Illustrative curls'};
  sample.photos = portraits.map(([src, caption], index) => {
    const id = 'profile-demo-' + index;
    photoCatalog[id] = {src, caption};
    return id;
  });
}

function portfolioPhotos(stylist){
  const service = priorityService(stylist);
  const photos = stylist.photos.map(id=>photoCatalog[id]);
  return photos.sort((a,b)=>Number(service && category(b.service||'')===service)-Number(service && category(a.service||'')===service));
}
function cardPortfolio(stylist, preview){
  const {name} = stylist;
  const photos = portfolioPhotos(stylist);
  if (!photos.length) return '';
  if (preview) {
    const photo = photos[0];
    return '<div class="card-portfolio"><img src="'+photo.src+'" alt="'+photo.caption+'"></div>';
  }
  const slides = photos.map((photo,index) =>
    '<figure'+(index?' aria-hidden="true"':'')+'><img src="'+photo.src+'" loading="lazy" draggable="false" alt="'+photo.caption+'"><button class="card-enlarge"'+(index?' tabindex="-1"':'')+' data-stylist="'+stylist.id+'" data-open-photo="'+index+'" aria-label="Enlarge photo: '+photo.caption+'"></button></figure>'
  ).join('');
  const controls = photos.length > 1
    ? '<button class="card-photo-control previous" type="button" data-gallery-step="-1" aria-label="Previous photo" aria-disabled="true">‹</button>'+
      '<button class="card-photo-control next" type="button" data-gallery-step="1" aria-label="Next photo">›</button>'+
      '<div class="card-photo-dots" role="group" aria-label="Choose portfolio photo">'+photos.map((_, index) =>
        '<button type="button" data-gallery-index="'+index+'" aria-label="Photo '+(index+1)+' of '+photos.length+'" aria-pressed="'+(index===0)+'"></button>'
      ).join('')+'</div>'
    : '';
  return '<div class="card-portfolio" role="group" aria-label="'+escapeHTML(name)+' portfolio"><div class="card-photo-track">'+slides+'</div>'+controls+'</div>';
}
function updateCardGallery(track){
  const gallery = track.parentElement;
  const index = Math.round(track.scrollLeft / track.clientWidth);
  gallery.querySelectorAll('[data-gallery-index]').forEach(dot =>
    dot.setAttribute('aria-pressed', Number(dot.dataset.galleryIndex) === index)
  );
  track.querySelectorAll('figure').forEach((slide,i)=>{
    slide.setAttribute('aria-hidden',String(i!==index));
    slide.querySelector('button').tabIndex=i===index?0:-1;
  });
  const previous = gallery.querySelector('.previous');
  const next = gallery.querySelector('.next');
  if (previous && next) {
    previous.setAttribute('aria-disabled',String(index===0));
    next.setAttribute('aria-disabled',String(index>=track.children.length-1));
    previous.disabled=false;
    next.disabled=false;
  }
}
function partialLocation(s){
  // Public Booksy listing 757930 gives a street but no building number.
  return s.publicProfile && !s.publicProfile.address && !s.publicProfile.locationType &&
    s.name==='Angel’s Beauty Lounge' && s.area==='Inglewood' ? 'Manchester Blvd, Inglewood, CA 90302' : '';
}
function salonAddress(s){
  const p=s.publicProfile;
  if (!p || p.locationType==='house-calls') return '';
  const address=String(p.address || '').trim();
  if (!/^\d+\s+\S/.test(address) || /after booking|upon booking/i.test(address)) return '';
  if (!address.toLowerCase().includes(s.area.toLowerCase()) && !/\b(CA|California)\b/i.test(address))
    return address+', '+s.area+', CA';
  return address.replace(/\bca\b/ig,'CA').replace(/\b[a-z]/g,c=>c.toUpperCase());
}
function cardTags(s){
  const match=priorityService(s);
  const tags=categories(s).sort((a,b)=>Number(b===match)-Number(a===match));
  const shown=tags.slice(0,3);
  return shown.map(label=>'<span class="tag'+(label===match?' matched':'')+'">'+escapeHTML(label)+'</span>').join('')+
    (tags.length>shown.length?'<a class="more-services" href="#stylist/'+s.id+'" aria-label="View all services for '+escapeHTML(s.name)+'">+'+(tags.length-shown.length)+' more</a>':'');
}
function bookingFacts(s) {
  const p=s.publicProfile || {};
  const facts=[];
  if(Number(p.startingPrice)>0 && Number.isFinite(Number(p.startingPrice)))
    facts.push('From '+Number(p.startingPrice).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:Number.isInteger(Number(p.startingPrice))?0:2}));
  if(p.clientStatus==='open') facts.push('Accepting new clients');
  if(p.clientStatus==='closed') facts.push('Existing clients only');
  return facts.length?'<p class="booking-facts">'+facts.join(' · ')+'</p>':'';
}
function card(s,preview=false,number=0){
  const area=s.area.replace(/^Los Angeles \/ /i,'').replace('Mid City','Mid-City');
  const prefix=number ? number+'.&nbsp;' : '';
  const location='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></svg>';
  return '<article class="card'+(selected===s.id?' selected':'')+'" data-card="'+s.id+'">'+
    cardPortfolio(s,preview)+
    '<div><h3><a href="#stylist/'+s.id+'">'+prefix+escapeHTML(s.name)+'</a></h3>'+
    '<p class="card-area">'+location+escapeHTML(area)+(s.publicProfile?.locationType==='house-calls'?' · House calls only':'')+'</p>'+
    '<div class="service-tags">'+cardTags(s)+'</div>'+bookingFacts(s)+'<div class="bar">'+bookmark(s)+'</div></div></article>';
}
function empty(){
  return '<div class="empty"><h2>Know a stylist we should add?</h2><p>No listings match your search yet.</p><button class="primary" data-recommend>Recommend a stylist</button> <button data-clear>'+(bounds&&view!=='list'?'Search a wider area':'Clear filters')+'</button></div>';
}
// Bounds returned by the USGS Topo export, converted from Web Mercator.
const laMapBounds = [[33.81,-118.67176963711744],[34.31,-118.06823036288249]];
async function addStreetMap(target) {
  if (sampleMode) return addFallbackMap(target);
  const base = document.createElement('div');
  base.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  target.getContainer().prepend(base);
  let gl, timer, sync;
  function fallback() {
    if (!base.isConnected) return;
    clearTimeout(timer);
    if (sync) target.off('move resize',sync);
    base.remove();
    gl?.remove();
    addFallbackMap(target);
  }
  try {
    timer = setTimeout(fallback,12000);
    const [style] = await Promise.all([
      fetch('https://tiles.openfreemap.org/styles/positron').then(r=>r.json()),
      new Promise((resolve,reject)=>{
        const script = document.createElement('script');
        script.src='https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.2/dist/maplibre-gl.js';
        script.crossOrigin='anonymous';
        script.integrity='sha384-1qC0PnXk2fgMDybOtZF1ui4LM5Sxm7o0TbEkwfxTTVdlZvuNENNGCKUub7d644HP';
        script.onload=resolve;
        script.onerror=reject;
        document.head.append(script);
      })
    ]);
    if (!base.isConnected) return;
    style.layers = style.layers.filter(l =>
      !/^(building|railway|aeroway|airport|highway_path|highway-name|highway-shield|road_shield|label_other|water.*label)/.test(l.id));
    const camera = () => {
      const {lat,lng} = target.getCenter();
      return {center:[lng,lat],zoom:target.getZoom()-1};
    };
    gl = new maplibregl.Map({container:base,style,...camera(),interactive:false,attributionControl:false});
    sync = e => {
      if (e.type==='resize') gl.resize();
      gl.jumpTo(camera());
    };
    target.on('move resize',sync);
    gl.once('load',()=>{
      clearTimeout(timer);
      target.attributionControl.addAttribution('<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
    });
  } catch { fallback(); }
}
function addFallbackMap(target) {
  L.imageOverlay('/la-map-detail.webp',laMapBounds,{attribution:'USGS The National Map'}).addTo(target);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    detectRetina:true,
    maxZoom:19,
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
  }).addTo(target);
}
function initMap(){
  if(map || view==='list')return;
  if(!window.L){$('#map-error').hidden=false;return}
  map=L.map('map',{zoomAnimation:sampleMode,markerZoomAnimation:sampleMode,minZoom:sampleMode?11:8,zoomSnap:sampleMode?1:0.25,maxZoom:14,maxBounds:sampleMode ? laMapBounds : [[33.72,-118.68],[34.35,-118.04]],maxBoundsViscosity:1})
    .setView(sampleMode ? [34.032,-118.348] : [33.95,-118.29], sampleMode ? 12 : 11);
  if (!sampleMode) {
    const points = stylists.map(s => s.point).filter(Boolean);
    if (points.length) map.fitBounds(points, {
      paddingTopLeft:[52,76], paddingBottomRight:[52,48], maxZoom:12, animate:false
    });
  }
  addStreetMap(map);
  layer=L.layerGroup().addTo(map);
  map.on('dragend zoomend',()=>{$('#area').hidden=false});
}
const inlineFilters = document.querySelectorAll('#stylist-search select');
inlineFilters.forEach(select => {
  select.onchange = () => {
    filters[select.name] = select.value;
    renderBrowse();
  };
});

function highlightMatch(id,active){
  if(view!=='split'||!layer)return;
  const card=[...$('#results').querySelectorAll('[data-card]')].find(el=>el.dataset.card===id);
  card?.classList.toggle('linked',active);
  layer.eachLayer(marker=>{
    if(marker.options.stylistId===id){
      marker.getElement()?.classList.toggle('linked',active);
      marker.setZIndexOffset(active?1000:0);
    }
  });
}
for(const type of ['mouseover','mouseout','focusin','focusout']){
  $('#results').addEventListener(type,event=>{
    const card=event.target.closest('[data-card]');
    if(card && !card.contains(event.relatedTarget)) highlightMatch(card.dataset.card,type==='mouseover'||type==='focusin');
  });
}
function renderBrowse(){
  const choices = filterChoices();
  inlineFilters.forEach(select => {
    const key = select.name;
    if (select.options.length === 1) {
      choices[key].forEach(value => select.add(new Option(value, value)));
    }
    select.value = filters[key] || '';
    select.classList.toggle('applied', !!filters[key]);
  });
  $('#layout').className=view;
  document.querySelectorAll('[data-quick]').forEach(button =>
    button.setAttribute('aria-pressed', button.dataset.quick === filters.service)
  );
  initMap();
  const results=stylists.filter(matches);
  if(!results.some(s=>s.id===selected))selected=null;
  $('#count').textContent=results.length+(results.length===1?' stylist':' stylists');
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view));
  $('#chips').innerHTML=Object.entries(filters).filter(([,v])=>v).map(([k,v])=>'<button class="chip" data-chip="'+k+'">'+escapeHTML(v)+' ×</button>').join('')+(bounds?'<button class="chip" data-chip="bounds">Map area ×</button>':'');
  $('#results').innerHTML=results.length?results.map((s,i)=>card(s,false,i+1)).join(''):empty();
  if(map&&view!=='list'){
    map.invalidateSize({pan:false});
    layer.clearLayers();
    // Separate shared area pins in screen pixels without changing their coordinates.
    const groups = new Map();
    for (const s of stylists) {
      if (!s.point) continue;
      const key = s.point.join(',');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    results.forEach((s,i)=>{
      if (!s.point) return;
      const group = groups.get(s.point.join(','));
      const offset = (group.indexOf(s) - (group.length - 1)/2) * 46;
      const marker=L.marker(s.point,{stylistId:s.id,icon:L.divIcon({className:'stylist-marker',iconSize:[32,32],iconAnchor:[16-offset,16],html:'<span class="pin '+(s.id===selected?'active':'')+'" style="display:grid;place-items:center">'+(i+1)+'</span>'}),title:s.name+' • '+s.area+' (approximate)',alt:s.name}).addTo(layer);
      marker.on('click',()=>selectPin(s.id));
      marker.on('mouseover',()=>highlightMatch(s.id,true));
      marker.on('mouseout',()=>highlightMatch(s.id,false));
      marker.getElement()?.addEventListener('focus',()=>highlightMatch(s.id,true));
      marker.getElement()?.addEventListener('blur',()=>highlightMatch(s.id,false));
    });
    $('#map-preview').innerHTML=selected?card(results.find(s=>s.id===selected),true):'';
    if (selected && !sampleMode) {
      const close = document.createElement('button');
      close.type = 'button';
      close.setAttribute('aria-label','Close stylist preview');
      close.textContent = '×';
      close.style.cssText = 'position:absolute;top:6px;right:6px;width:42px;height:42px;min-height:0;padding:0;border-radius:50%;background:var(--paper);color:var(--ink);font-size:26px;line-height:1;z-index:3';
      close.onclick = closePreview;
      $('#map-preview .card').prepend(close);
    }
  }
}
function closePreview(){
  const id = selected;
  selected = null;
  renderBrowse();
  layer.eachLayer(marker => {
    if (marker.options.stylistId === id) marker.getElement()?.focus({preventScroll:true});
  });
}
document.addEventListener('keydown', e => {
  if (e.key==='Escape' && selected && !sampleMode && !browse.hidden && view!=='list' && !document.querySelector('dialog[open]')) closePreview();
});
function selectPin(id){
  selected=id;
  renderBrowse();
  if(view==='split')$('#results [data-card="'+id+'"]')?.scrollIntoView({block:'nearest'});
}
const serviceDetails = {
  Braids:['Protective braid styles tailored to your preferred look.', 'Parting, braiding, and finishing.', 'Confirm whether to bring braiding hair.'],
  'Curly cuts': ['Shape and trim tailored to how your coils sit and shrink.', 'Wash, detangling, and a shaping cut.', 'New clients start with a consultation.'],
  'Wash n go': ['Wash-and-style appointment that defines your natural curl pattern.', 'Cleanse, condition, curl definition, and drying.', 'Ask about adding a trim.'],
  'Loc retwists': ['Maintenance for existing locs, focusing on new growth at the roots.', 'Part cleanup and root retwist.', 'Arrive with your locs loose. Confirm wash options before your visit.'],
  'Trims': ['Remove worn ends while preserving your overall length and shape.', 'Ends assessment and trim.', 'Share your chemical treatment history before the appointment.'],
  'Blow-out': ['A blow-dry that stretches and shapes your hair for a soft finish.', 'Wash, detangling, and blow-dry styling.', 'Ask about adding a trim or a flat-iron finish.'],
  'Wig installs': ['Fit and secure a wig with a finish suited to the unit.', 'Wig fitting, placement, and basic styling.', 'Confirm which wig types are supported and whether braid-down is included.'],
  'Extensions': ['Add length or fullness using an extension method discussed at consultation.', 'Method consultation, installation, and blending.', 'Confirm the method and whether to bring your own hair.'],
  'Weave installs': ['A sew-in that attaches wefts to a braided base.', 'Braid-down, weft installation, and basic blending.', 'Confirm bundle requirements and whether to arrive washed and detangled.']
};
const serviceAddOns = {
  Braids:'Wash and blow-out or braid takedown.',
  'Curly cuts':'Deep conditioning or a scalp treatment.',
  'Wash n go':'Trim or deep conditioning.',
  'Loc retwists':'Wash, deep cleanse, or loc styling.',
  'Trims':'Deep conditioning or a blow-out.',
  'Blow-out':'Trim or flat-iron finish.',
  'Wig installs':'Braid-down or lace customization.',
  'Extensions':'Custom blending cut or extension removal.',
  'Weave installs':'Shampoo and prep or a blending trim.'
};
const serviceVariants = {
  Braids:['Box braids','Cornrows'],
  'Curly cuts':['Coil shaping','Maintenance trim'],
  'Wash n go':['Curl definition','Wash and set'],
  'Loc retwists':['Root retwist','Part cleanup and retwist'],
  'Trims':['Ends trim','Shape refresh'],
  'Blow-out':['Stretch blow-out','Finished blow-out'],
  'Wig installs':['Lace-front install','Glueless wig fitting'],
  'Extensions':['Tape-in install','Extension blending'],
  'Weave installs':['Traditional sew-in','Leave-out sew-in']
};
const businessNotes = {
  nia:'I shape curls and coils around how you wear your hair day to day.',
  jade:'I focus on gentle loc maintenance and keeping your parts tidy.',
  avery:'Tell me about past color or chemical treatments so we can plan your service together.',
  imani:'Bring your unit so we can talk through the fit and the look you want.',
  riley:'We’ll talk through your routine and preferred length before choosing an extension method.',
  taylor:'I’ll help you plan your bundles and leave-out before your install.'
};
function serviceMenu(stylist){
  if (!sampleMode) {
    return services(stylist).map(service=>{
      const {name,description,extras}=stylist.details.find(item=>item.name===service)||{name:service};
      const gallery=stylist.photos.map(id=>photoCatalog[id]).filter(photo=>photo.service===name)
        .map(photo=>'<img loading="lazy" style="width:100%;height:auto;border-radius:12px" src="'+photo.src+'" alt="'+photo.caption+'">').join('');
      if(!description && !extras && !gallery)return '<p class="service-row">'+escapeHTML(quickServices.find(([,v])=>v===name)?.[0]||name)+'</p>';
      return (
      '<details class="service-detail"><summary>'+escapeHTML(name)+'</summary>'+
      (description ? '<p>'+escapeHTML(description)+'</p>' : '')+
      (extras ? '<p><strong>Add-ons</strong><br>'+escapeHTML(extras)+'</p>' : '')+gallery+'</details>');
    }).join('');
  }
  return services(stylist).map((name, index) => {
    const [description, included, prep] = serviceDetails[name];
    return '<details class="service-detail" name="profile-services"'+(profileDemo && index===0?' open':'')+'><summary>'+name+'</summary>'+
      '<ul class="service-variants">'+serviceVariants[name].map(variant=>'<li>'+variant+'</li>').join('')+'</ul>'+
      '<p>'+description+'</p><dl><dt>What’s included</dt><dd>'+included+'</dd>'+
      '<dt>Good to know</dt><dd>'+prep+'</dd><dt>Add-ons</dt><dd>'+serviceAddOns[name]+'</dd></dl></details>';
  }).join('');
}
function publicLink(value, field) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const raw = field === 'instagram' ? value.trim().replace(/^www\.instagram\//i,'www.instagram.com/') : value.trim();
  const social = field === 'instagram' ? 'https://www.instagram.com/' : field === 'tiktok' ? 'https://www.tiktok.com/@' : '';
  const candidate = social && /^@?[a-z0-9_.]+$/i.test(raw) && (raw.startsWith('@') || !raw.includes('.'))
    ? social + raw.replace(/^@/,'') : /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
  try {
    const url = new URL(candidate);
    return ['http:','https:'].includes(url.protocol) && url.hostname.includes('.') && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
function profileLinks(stylist){
  if (!sampleMode) {
    const links = [['booking','Book an appointment'],['website','Website'],['instagram','Instagram'],['tiktok','TikTok']].map(([field,label]) => {
      const href = publicLink(stylist.publicProfile[field], field);
      return href ? '<a href="'+escapeHTML(href)+'" target="_blank" rel="noopener noreferrer"><span style="text-decoration:underline;text-underline-offset:3px">'+label+'</span><span aria-hidden="true" style="text-decoration:none;font-size:1.15em">↗</span></a>' : '';
    });
    const phone = stylist.phone.replace(/[^+0-9]/g,'');
    if (phone) links.push('<a href="tel:'+phone+'"><span>Phone</span><span>'+escapeHTML(stylist.phone)+'</span></a>');
    return '<h2>Contact</h2><div class="contact-rows">'+(links.filter(Boolean).join('') || '<p>No public contact details provided.</p>')+'</div>';
  }
  const slug = stylist.name.toLowerCase().replace(/[^a-z]/g,'');
  const links = [['Website',slug+'.example'],['Instagram','@'+slug],['TikTok','@'+slug]]
    .map(([label,value])=>'<a href="#link/'+stylist.id+'/'+label.toLowerCase()+'"><span>'+label+'</span><span>'+value+'</span></a>');
  if(profileDemo) links.unshift('<div class="preview-contact-row"><span>Booking</span><span>Consultations by appointment</span></div>');
  if(stylist.phone) links.push('<a href="tel:'+stylist.phone.replace(/[^+0-9]/g,'')+'"><span>Phone</span><span>'+stylist.phone+'</span></a>');
  return '<h2>Contact</h2><div class="contact-rows">'+links.join('')+'</div>';
}
function addressLink(s){
  const address=salonAddress(s)||partialLocation(s);
  if(!address)return escapeHTML(s.area);
  return '<button type="button" class="address-link" aria-haspopup="dialog" data-maps="'+s.id+'">'+escapeHTML(address)+'</button>';
}
const mapChoice=document.createElement('dialog');
mapChoice.id='map-choice';
mapChoice.setAttribute('aria-labelledby','map-choice-title');
document.body.append(mapChoice);
function chooseMaps(s){
  const partial=partialLocation(s);
  const address=salonAddress(s)||partial;
  if(!address)return;
  const q=encodeURIComponent(address);
  mapChoice.innerHTML='<h2 id="map-choice-title">Open in Maps</h2><p>'+escapeHTML(address)+'</p>'+
    (partial?'<p>Street only. Contact the salon for the building number.</p>':'')+
    '<a href="https://maps.apple.com/?q='+q+'" target="_blank" rel="noopener noreferrer">Apple Maps</a>'+
    '<a href="https://www.google.com/maps/search/?api=1&amp;query='+q+'" target="_blank" rel="noopener noreferrer">Google Maps</a>'+
    '<button type="button" data-close>Cancel</button>';
  mapChoice.showModal();
}
mapChoice.addEventListener('click',event=>{
  if(event.target.closest('a'))mapChoice.close();
});
function profileLocation(stylist){
  if (!sampleMode) {
    const p = stylist.publicProfile;
    const houseCalls = p.locationType === 'house-calls';
    const address = salonAddress(stylist);
    if (partialLocation(stylist)) return '<section><h2>Location</h2><p>'+addressLink(stylist)+'</p><p>Contact the salon for the building number.</p><a href="https://booksy.com/en-us/757930_angels-beauty-lounge_hair-salon_119306_inglewood" target="_blank" rel="noopener noreferrer">View on Booksy</a></section>';
    const note = houseCalls ? 'House calls only' : /after booking|upon booking/i.test(p.address || '')
      ? 'Exact address shared after booking.' : 'Contact the stylist for the street address.';
    return '<section><h2>Location</h2><p>'+addressLink(stylist)+'</p>'+
      (address ? '' : '<p>'+note+'</p>')+'</section>';
  }
  const [lat, lng] = stylist.point;
  const mapImage = stylist.area.toLowerCase().replaceAll(' ', '-');
  return '<section><h2>Location</h2><p>'+stylist.area+' · Approximate neighborhood</p>'+(profileDemo?'<p>Private studio in '+stylist.area+'. Exact address shared after booking.</p>':'')+
    '<div class="profile-map-preview"><img class="area-map" src="/neighborhood-maps/'+mapImage+'.webp" width="1440" height="720" loading="lazy" alt="Street map of '+stylist.area+'">'+
    '<span class="neighborhood-marker" aria-hidden="true"></span><small class="map-source">USGS The National Map</small></div>'+
    '<a href="https://www.openstreetmap.org/#map=14/'+lat+'/'+lng+'" target="_blank" rel="noopener noreferrer">Open neighborhood map</a></section>';
}
async function shareProfile(stylist){
  const url = new URL('#stylist/'+stylist.id, window.location.href).href;
  if(navigator.share){
    try{await navigator.share({title:stylist.name+' · The Texture Guide',url});return}
    catch(error){if(error.name==='AbortError')return}
  }
  try{await navigator.clipboard.writeText(url);toast('Profile link copied')}
  catch{window.prompt('Copy this profile link',url)}
}
const profileTabs = [['overview','Work'],['services','Services'],['location','Location'],['business','About'],['contact','Contact']];
function markProfileSection(name){
  page.querySelectorAll('[data-profile-tab]').forEach(button => {
    if(button.dataset.profileTab===name)button.setAttribute('aria-current','location');
    else button.removeAttribute('aria-current');
  });
}
function scrollToProfileSection(name){
  const section = $('#panel-'+name);
  if(!section)return;
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
  if (profileDemo && window.parent !== window) {
    const tabsHeight = $('.profile-nav').offsetHeight;
    const destination = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({top: Math.max(0, destination - (name === 'overview' ? 0 : tabsHeight + 6)), behavior});
  } else {
    section.focus({preventScroll:true});
    section.scrollIntoView({block:'start',behavior});
  }
  markProfileSection(name);
}
function syncProfileNavigation(){
  const navigation = $('.profile-tabs');
  if(!navigation)return;
  const edge = navigation.getBoundingClientRect().bottom + 18;
  let active = 'overview';
  for(const [name] of profileTabs){
    if($('#panel-'+name).getBoundingClientRect().top<=edge)active=name;
  }
  if(window.scrollY>0 && window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2)active=profileTabs[profileTabs.length-1][0];
  markProfileSection(active);
}
window.addEventListener('scroll',syncProfileNavigation,{passive:true});
function bookingAction(s){
  if(sampleMode)return profileDemo?'<a class="primary book-now" href="#booking/'+s.id+'">Book an appointment</a>':'';
  const url=publicLink(s.publicProfile.booking,'booking');
  if(url)return '<a class="primary book-now" href="'+escapeHTML(url)+'" target="_blank" rel="noopener noreferrer">Book an appointment <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg></a>';
  const phone=s.phone.replace(/[^+0-9]/g,'');
  return /^\+?\d{7,15}$/.test(phone)?'<a class="primary book-now" href="tel:'+phone+'">Call to book</a>':'';
}
function profile(s){
  const photos = portfolioPhotos(s);
  const gallery = photos.length
    ? '<div class="profile-mosaic'+(photos.length===1?' solo':'')+'" role="group" aria-label="Portfolio previews">'+photos.slice(0,3).map((photo,index)=>
        '<button data-stylist="'+s.id+'" data-open-photo="'+index+'" aria-label="Enlarge '+photo.caption+'"><img src="'+photo.src+'" alt="'+photo.caption+'"></button>'
      ).join('')+'<button class="mosaic-all" data-gallery="'+s.id+'">View all '+photos.length+' photos</button></div>'
    : '';
  const panels = {
    services:'<h2>Services</h2>'+(s.prep ? '<p class="visit-note">'+s.prep+'</p>' : '')+serviceMenu(s),
    location:profileLocation(s),
    business:'<h2>About the stylist</h2><p>'+(profileDemo ? 'I’m Nia, a West Adams stylist specializing in cuts for curls and coils. I shape hair around how you wear it day to day, whether that’s a wash n go or a stretched style. I’ll walk you through the products and techniques we use so you can recreate the look at home.' : sampleMode ? businessNotes[s.id] : escapeHTML(s.publicProfile.bio || 'No bio provided.'))+'</p>',
    contact:profileLinks(s)
  };
  page.innerHTML='<article class="profile"><div id="panel-overview" tabindex="-1"><a class="profile-back" href="#browse" aria-label="All stylists"><span aria-hidden="true"></span></a>'+gallery+'</div><div class="profile-toolbar">'+
    '<h1>' + escapeHTML(s.name) + '</h1>'+
    '<div class="profile-actions">'+bookmark(s)+'<button class="profile-share" type="button" data-share="'+s.id+'" aria-label="Share profile"><svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M7 10H5v10h14V10h-2"/></svg></button></div></div>'+
    '<div class="profile-heading"><div class="profile-facts">' + addressLink(s) + bookingFacts(s) + '</div><div class="service-tags">'+services(s).map(service=>'<span class="tag">'+escapeHTML(quickServices.find(([,value])=>value===service)?.[0]||service)+'</span>').join('')+'</div></div>'+
    bookingAction(s)+
    '<div class="profile-nav"><div class="profile-tabs" role="navigation" aria-label="Profile sections">'+profileTabs.map(([key,label])=>
      '<button type="button" id="tab-'+key+'" data-profile-tab="'+key+'" aria-controls="panel-'+key+'">'+label+'</button>'
    ).join('')+'</div></div>'+profileTabs.slice(1).map(([key])=>
      '<div class="profile-panel" id="panel-'+key+'" tabindex="-1">'+panels[key]+'</div>'
    ).join('')+'</article>';
  markProfileSection('overview');

}
let activeRoute='';
document.querySelector('.skip-main')?.addEventListener('click',event=>{
  event.preventDefault();
  document.querySelector('main').focus();
});
function route(){
  const hash=location.hash.slice(1)||'browse';
  const oldRoute=activeRoute;
  if(activeRoute==='browse'&&hash!=='browse'){scroll=window.scrollY;listScroll=$('#results').scrollTop}
  if(mapChoice.open)mapChoice.close();
  activeRoute=hash;
  browse.hidden=hash!=='browse';page.hidden=!browse.hidden;
  document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+(hash.startsWith('stylist/')||hash.startsWith('booking/')||hash.startsWith('link/')?'browse':hash)?'page':'false'));
  const s=stylists.find(s=>s.id===hash.split('/')[1]);
  if(hash==='browse'){document.title='Find an LA hairstylist | The Texture Guide';renderBrowse();requestAnimationFrame(()=>{$('#results').scrollTop=listScroll;window.scrollTo(0,scroll);if(oldRoute && oldRoute!==hash){const previous=stylists.find(s=>s.id===oldRoute.split('/')[1]);(previous && document.querySelector('[data-card="'+previous.id+'"] h3 a') || $('#count')).focus({preventScroll:true})}});return}
  if(hash.startsWith('stylist/')&&s){profile(s)}
  else if(hash.startsWith('link/')&&s){
    const labels={contact:'Contact info',website:'Website',instagram:'Instagram',tiktok:'TikTok'};
    const label=labels[hash.split('/')[2]] || 'Profile link';
    page.innerHTML='<div class="profile"><a href="#stylist/'+s.id+'">Back to profile</a><h1>'+label+'</h1><p>' + escapeHTML(s.name) + ' is a sample stylist. A live listing will show their verified public contact details or link.</p></div>';
  }
  else if(hash.startsWith('booking/')&&s)page.innerHTML='<div class="profile"><a href="#stylist/'+s.id+'">Back to profile</a><h1>Booking handoff</h1><p>' + escapeHTML(s.name) + ' is a sample listing. A verified booking or consultation link will open here for a live listing.</p></div>';
  else if(hash==='saved'){const items=stylists.filter(s=>saved.includes(s.id));page.innerHTML='<div class="profile"><h1>Saved stylists</h1><p>Saved in this browser.</p>'+(items.length?items.map(s=>card(s)).join(''):'<p>Save stylists you’d like to come back to.</p><a class="primary" href="#browse">Browse stylists</a>')+'</div>'}
  else page.innerHTML='<div class="profile"><h1>About the guide</h1><p>A Los Angeles directory for finding stylists who work with natural and chemically treated hair.</p>'+(sampleMode ? '<p>This preview uses fictional profiles and approximate locations.</p>' : '')+'<button class="primary" data-recommend>Recommend a stylist</button></div>';
  window.scrollTo(0,0);
  const heading=page.querySelector("h1"); if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});document.title=heading.textContent+" | The Texture Guide";}
}
function toast(message,link=false){
  clearTimeout(toastTimer);
  $('#toast').innerHTML=message+(link?' <a href="#saved">View saved</a>':'');
  toastTimer=setTimeout(()=>$('#toast').textContent='',4500);
}
function save(id){
  const exists=saved.includes(id);
  saved=exists?saved.filter(item=>item!==id):[...saved,id];
  const persisted=write('hair-guide-saved',saved);
  if(activeRoute==='saved')route();
  else document.querySelectorAll('[data-save="'+id+'"]').forEach(b=>{b.setAttribute('aria-label',bookmarkLabel(stylists.find(s=>s.id===id)));b.setAttribute('aria-pressed',!exists)});
  toast(persisted?(exists?'Stylist removed':'Stylist saved'):'Bookmark updated for this session',!exists);
}
$('#filters').onclick=()=>{
  $('#fields').innerHTML=Object.entries(groups).map(([key,label])=>'<label>'+label+'<select name="'+key+'"><option value="">Any</option>'+filterChoices()[key].map(v=>'<option '+(filters[key]===v?'selected ':'')+'>'+escapeHTML(v)+'</option>').join('')+'</select></label>').join('');
  $('#filter-dialog').showModal();
};
$('#filter-form').onreset=e=>{e.preventDefault();e.currentTarget.querySelectorAll('select').forEach(select=>select.value='')};
$('#filter-form').onsubmit=e=>{e.preventDefault();filters=Object.fromEntries(new FormData(e.currentTarget));$('#filter-dialog').close();renderBrowse()};
$('#recommend-form').onsubmit=e=>{
  e.preventDefault();
  const item=Object.fromEntries(new FormData(e.currentTarget));
  if(!['https:','http:'].includes(new URL(item.link).protocol)){toast('Enter a public web link');return}
  if(!write('hair-guide-recommendations',[...read('hair-guide-recommendations'),item])){toast('This browser could not save the recommendation');return}
  e.currentTarget.reset();$('#recommend-dialog').close();toast('Recommendation saved in this browser. Thank you!');
};
query.oninput=renderBrowse;
$('#stylist-search').onsubmit = event => {
  event.preventDefault();
  renderBrowse();
  $('#count').focus();
};
$('#area').onclick=()=>{bounds=map.getBounds();$('#area').hidden=true;renderBrowse()};
wide.onchange=()=>{view=wide.matches?'split':mobileView;if(!browse.hidden)renderBrowse()};
document.addEventListener('scroll', event => {
  if (event.target.classList?.contains('card-photo-track')) updateCardGallery(event.target);
}, {capture:true, passive:true});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.maps){chooseMaps(stylists.find(s=>s.id===d.maps));return}
  if(d.profileTab){scrollToProfileSection(d.profileTab);return}
  if(d.share){shareProfile(stylists.find(stylist=>stylist.id===d.share));return}
  if (d.galleryIndex !== undefined || d.galleryStep) {
    const track = b.closest('.card-portfolio').querySelector('.card-photo-track');
    const current = Math.round(track.scrollLeft / track.clientWidth);
    const index = d.galleryStep ? current + Number(d.galleryStep) : Number(d.galleryIndex);
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    track.scrollTo({left:index * track.clientWidth, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':behavior});
    return;
  }

  if(d.quick){
    if(filters.service===d.quick)delete filters.service;
    else filters.service=d.quick;
    renderBrowse();
  }
  if(d.view&&!wide.matches){mobileView=d.view;view=mobileView;renderBrowse()}
  if(d.chip){if(d.chip==='bounds')bounds=null;else delete filters[d.chip];renderBrowse()}
  if('clear' in d){if(bounds&&view!=='list')bounds=null;else{filters={};bounds=null;query.value=''}renderBrowse()}
  if('close' in d)b.closest('dialog').close();
  if('recommend' in d){const f=$('#recommend-form');f.elements.service.value=filters.service||'';f.elements.neighborhood.value=filters.area||'';$('#recommend-dialog').showModal()}
  if(d.save)save(d.save);
  if(d.gallery){
    const stylist=stylists.find(item=>item.id===d.gallery);
    const gallery=$('#gallery-dialog');
    gallery.querySelector('h2').textContent=stylist.name+'’s photos';
    gallery.querySelector('.gallery-grid').innerHTML=portfolioPhotos(stylist).map((photo,index)=>
      '<button data-stylist="'+stylist.id+'" data-open-photo="'+index+'" aria-label="Enlarge photo: '+photo.caption+'"><img loading="lazy" src="'+photo.src+'" alt=""></button>'
    ).join('');
    gallery.showModal();
    gallery.scrollTop=0;
  }
  if(d.openPhoto!==undefined){
    const stylist=stylists.find(item=>item.id===d.stylist);
    const photos=portfolioPhotos(stylist);
    const index=Number(d.openPhoto);
    const dialog=$('#photo-dialog');
    const track=dialog.querySelector('.viewer-track');
    track.innerHTML=photos.map(photo=>'<figure><img src="'+photo.src+'" alt="'+photo.caption+'"><figcaption>'+photo.caption+'</figcaption></figure>').join('');
    dialog.showModal();
    track.scrollLeft=index*track.clientWidth;
    updateViewer();

  }
});
const viewerTrack=$('.viewer-track');
function updateViewer(){
  if(!viewerTrack.clientWidth)return;
  const index=Math.round(viewerTrack.scrollLeft/viewerTrack.clientWidth);
  const count=viewerTrack.children.length;
  $('.viewer-controls span').textContent=(index+1)+' / '+count;
  $('[data-photo-step="-1"]').disabled=index<=0;
  $('[data-photo-step="1"]').disabled=index>=count-1;
}
viewerTrack.addEventListener('scroll',updateViewer,{passive:true});
$('.viewer-controls').addEventListener('click',event=>{
  const step=event.target.closest('[data-photo-step]');
  if(step)viewerTrack.scrollBy({left:Number(step.dataset.photoStep)*viewerTrack.clientWidth});
});
// Apply editorial corrections only to matching public copy. Keep submissions intact.
const copyEdits = new Map([
  ['Luxe Color + Highlughts','Luxe Color + Highlights'],
  ['Silk Press','Silk press'],
  ['Smoothing Treatment','Smoothing treatment'],
  ['Quick Weave','Quick weave'],
  ['Two strand twists','Two-strand twists'],
  ['wash blow dry trim deep condition','Wash, blow-dry, trim, and deep conditioning.'],
  ['Shampoo + conditioner + treatment + trim + Corn row, Mini twist, finger coils, flexi rod set','Shampoo, conditioner, treatment, and trim, plus cornrows, mini twists, finger coils, or a flexi-rod set.'],
  ['Full head color + highlights','Full-head color and highlights'],
  ['Doublecrown Beauty is your beauty destination for braids, Locs, Sew-in and Up-do’s. We are located in Glendale ca and  Los Angeles surroundings.','Doublecrown Beauty is your beauty destination for braids, locs, sew-ins, and updos. We’re based in Glendale, CA, and serve the surrounding Los Angeles area.'],
  ['441 w Colorado st glendale ca 91204','441 W Colorado St, Glendale, CA 91204'],
  ['415 West Manchester blvd #104 Inglewood Ca 90301','415 West Manchester Blvd #104, Inglewood, CA 90301']
]);
function edited(value){
  const text=typeof value==='string'?value.trim():'';
  return copyEdits.get(text)||text;
}
async function loadDirectory() {
  if (sampleMode) return;
  const endpoint = 'https://vtjhmxihlzvyetrfngpq.supabase.co/rest/v1/rpc/texture_guide_directory';
  const response = await fetch(endpoint, {method:'POST', headers:{
    apikey:'sb_publishable_6CJ8o-1laBy1h-c1TuhaFA_1fKBLIqo',
    'Content-Type':'application/json'
  }, body:'{}', signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error('Directory request failed');
  for (const {slug,profile:p} of await response.json()) {
    p.bio=edited(p.bio);
    p.address=edited(p.address);
    const area = p.area.trim().replace(/\s*,?\s+CA$/i,'');
    const areaPoints = {inglewood:[33.961,-118.353],'long beach':[33.770,-118.194],glendale:[34.146,-118.255],
      'sherman oaks':[34.151,-118.449], 'studio city':[34.140,-118.388], 'los angeles / west adams / mid city':[34.039,-118.350],
      'west adams':[34.032,-118.350], 'mid city':[34.049,-118.350]};
    const details = (p.services || []).filter(service => typeof service.name === 'string' && service.name.trim()).map(item=>({name:edited(item.name),description:edited(item.description),extras:edited(item.extras)}));
    const tags = [...new Set([...(p.tags || []).filter(tag => typeof tag === 'string').map(edited), ...details.map(service => service.name.trim())])];
    const photos = (p.photos || []).filter(src => typeof src === 'string' && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src)).map((src,index) => {
      const id = slug + '-' + index;
      const info=p.photoInfo?.[index] || {};
      const service=edited(info.service||'');
      photoCatalog[id] = {src,service,caption:escapeHTML(info.alt?.trim() || (service||'Portfolio')+' photo '+(index+1))};
      return id;
    });
    stylists.push({id:slug,name:p.name.trim(),area,otherServices:tags,terms:'',hair:[],details,photos,
      phone:typeof p.phone === 'string' ? p.phone : '', point:areaPoints[area.toLowerCase()] || null,publicProfile:p});
  }
}
document.querySelector('#count').textContent = 'Loading stylists…';
loadDirectory().then(() => {
  window.addEventListener('hashchange',route);
  route();
}).catch(() => {
  browse.hidden = false;
  page.hidden = true;
  document.querySelector('#count').textContent = 'Directory unavailable';
  document.querySelector('#results').innerHTML = '<p>We couldn’t load the directory. Reload the page to try again.</p>';
});
