const form = document.querySelector('#listing');
const services = document.querySelector('#services');
const photos = document.querySelector('#photos');
const feedback = document.querySelector('#feedback');
const preview = document.querySelector('#preview');
const draftState = document.querySelector('#draft-state');
const key = 'la-hair-guide-stylist-draft';
const fields = ['name', 'locationType', 'area', 'address', 'bio', 'booking', 'website', 'instagram', 'tiktok', 'phone', 'startingPrice', 'clientStatus'];
let listing = {services: [], photos: [], status: 'Draft'};

const draftDB = new Promise((resolve,reject)=>{
  const request = indexedDB.open('texture-studio',1);
  request.onupgradeneeded = ()=>request.result.createObjectStore('drafts');
  request.onerror = ()=>reject(request.error);
  request.onsuccess = ()=>resolve(request.result);
});
async function draft(action) {
  const db = await draftDB;
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('drafts','readwrite');
    const request = action(tx.objectStore('drafts'));
    tx.oncomplete = ()=>resolve(request.result);
    tx.onabort = ()=>reject(tx.error);
  });
}
window.clearTextureDraft = async ()=>{
  localStorage.removeItem(key);
  await draft(store=>store.delete(key));
};
try {
  const saved = await draft(store=>store.get(key)) || JSON.parse(localStorage.getItem(key));
  if (saved) {
    listing = saved;
    draftState.textContent = saved.status === 'Under review' ? 'Last submitted version saved on this device.' : 'Draft saved on this device.';
  }
} catch {
  feedback.textContent = 'Your saved draft could not be loaded.';
}

const normalizeServiceName = name => /^coily cuts$/i.test(name.trim()) ? 'Curly cuts' : name;
listing.serviceTags = [...new Set((listing.serviceTags || []).map(normalizeServiceName))];
for (const service of listing.services) service.name = normalizeServiceName(service.name);
const serviceTags = document.querySelector('#studio-service-tags');
serviceTags.innerHTML = quickServices.map(([label,value]) =>
  `<button type="button" data-category="${escape(value)}" aria-pressed="${listing.serviceTags.includes(value)}">${escape(label)}</button>`
).join('');
serviceTags.addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  const category = button.dataset.category;
  const selected = listing.serviceTags.includes(category);
  listing.serviceTags = selected
    ? listing.serviceTags.filter(value => value !== category)
    : [...listing.serviceTags, category];
  button.setAttribute('aria-pressed', String(!selected));
  renderPhotos();
  refresh();
});

function escape(value = '') {
  return String(value).replace(/[&<>"']/g, character =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character]);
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
function salonAddress(s){
  const p=s.publicProfile;
  if (!p || p.locationType==='house-calls') return '';
  const address=String(p.address || '').trim();
  if (!/^\d+\s+\S/.test(address) || /after booking|upon booking/i.test(address)) return '';
  if (!address.toLowerCase().includes(s.area.toLowerCase()) && !/\b(CA|California)\b/i.test(address))
    return address+', '+s.area+', CA';
  return address.replace(/\bca\b/ig,'CA').replace(/\b[a-z]/g,c=>c.toUpperCase());
}

for (const field of fields) form.elements[field].value = listing[field] || '';

function renderServices() {
  services.innerHTML = listing.services.map((service, index) => `
    <fieldset data-service="${index}">
      <legend>${escape(service.saved ? service.name : 'Service ' + (index + 1))}</legend>
      ${service.saved ? `<button type="button" data-edit-service="${index}">Edit service</button>` : `
      <label>Service name *<input data-field="name" maxlength="100" value="${escape(service.name)}"></label>
      <label>What’s included<textarea data-field="description" rows="2" maxlength="500">${escape(service.description)}</textarea></label>
      <label>Add-ons<textarea data-field="extras" rows="2" maxlength="300">${escape(service.extras)}</textarea></label>
      `}
      <div class="service-photo-editor" data-service-photos="${escape(service.id)}"></div>
      ${service.saved ? '' : `<button type="button" class="primary" data-save-service="${index}">Save service</button>`}
      <button type="button" data-remove-service="${index}">Remove service</button>
    </fieldset>`).join('');
}

const destination = document.querySelector('#photo-target') || document.createElement('select');
const countFor = id => listing.photos.filter(p=>(p.service||'')===id).length;
const serviceKey = value => normalizeServiceName(String(value || '')).trim().toLowerCase();
const categoryPrefix = 'category:';
function portfolioTargets() {
  const targets = listing.services.filter(s=>s.name.trim()).map(s=>({id:s.id,name:s.name}));
  for (const [label,value] of quickServices) {
    if (!listing.serviceTags.includes(value)) continue;
    const existing = targets.find(s=>[serviceKey(value),serviceKey(label)].includes(serviceKey(s.name)));
    if (existing) existing.name = label;
    else targets.push({id:categoryPrefix+value,name:label});
  }
  return targets;
}
// Convert a category to a normal named service only when a photo is assigned.
function materializeTarget(id) {
  if (!id.startsWith(categoryPrefix)) return id;
  const value = id.slice(categoryPrefix.length);
  const label = quickServices.find(([,v])=>v===value)?.[0] || value;
  const existing = listing.services.find(s=>[serviceKey(value),serviceKey(label)].includes(serviceKey(s.name)));
  if (existing) return existing.id;
  const service = {id:crypto.randomUUID(),name:value,description:'',extras:'',saved:true};
  listing.services.push(service);
  renderServices();
  return service.id;
}
function updateTargets() {
  const current = destination.value;
  destination.replaceChildren(new Option('General portfolio ('+countFor('')+'/10)',''));
  for (const service of portfolioTargets()) {
    destination.add(new Option(service.name+' ('+countFor(service.id)+'/10)',service.id));
  }
  destination.value = Array.from(destination.options).some(o=>o.value===current) ? current : '';
}
function photoRow(photo, index) {
  return `
    <div class="photo-row">
      <img src="${escape(photo.src)}" alt="${escape(photo.alt||'Portfolio photo '+(index+1))}">
      <div>
        <label>Service for photo ${index + 1}
          <select data-photo-service="${index}">
            <option value="">General portfolio</option>
            ${portfolioTargets().map(service =>
              `<option value="${escape(service.id)}" ${photo.service === service.id ? 'selected' : ''}>${escape(service.name)}</option>`).join('')}
          </select>
        </label>
        <label>Describe photo ${index+1} for screen readers (required)<input data-alt="${index}" required maxlength="180" value="${escape(photo.alt||'')}"></label>
        <div class="photo-controls">
          <button type="button" data-cover="${index}" aria-pressed="${photo.cover}">${photo.cover ? 'Cover photo' : 'Set as cover'}</button>
          <button type="button" data-remove-photo="${index}">Remove photo</button>
        </div>
      </div>
    </div>`;
}
const categoryPhotoUploads = document.querySelector('#category-photo-uploads');
function inlinePhotos(target, name, canUpload = true) {
  const count = countFor(target);
  const disabled = !canUpload || portfolioUpload.disabled || count >= 10;
  return `<div class="service-photo-heading"><strong>Service photos</strong><span>${count}/10</span></div>
    <label class="inline-photo-label">Add photos for ${escape(name || 'this service')}
      <input type="file" data-service-upload="${escape(target)}" accept="${escape(portfolioUpload.accept)}" multiple ${disabled ? 'disabled' : ''}>
    </label>
    <p class="service-photo-hint">${!canUpload ? 'Enter a service name to add photos.' : count >= 10 ? 'Photo limit reached.' : 'Add up to 10 photos.'}</p>
    <p class="inline-photo-feedback" role="status" data-upload-feedback="${escape(target)}"></p>
    ${listing.photos.map((photo,index) => photo.service === target ? photoRow(photo,index) : '').join('')}`;
}
function renderPhotoReview() {
  const grid=document.querySelector('#photo-review-grid');
  const count=document.querySelector('#photo-review-count');
  count.textContent=listing.photos.length ? listing.photos.length+' '+(listing.photos.length===1?'photo':'photos')+' added' : 'No photos added yet.';
  grid.innerHTML=listing.photos.map((photo,index)=>{
    const service=listing.services.find(item=>item.id===photo.service);
    const name=portfolioTargets().find(item=>item.id===photo.service)?.name || service?.name || 'General portfolio';
    return `<div class="photo-review-item${photo.cover?' is-cover':''}">
      <img src="${escape(photo.src)}" alt="${escape(photo.alt||'Portfolio photo '+(index+1))}">
      <div class="photo-review-item-details">
        <span>${escape(name)}</span>
        <button type="button" data-cover="${index}" aria-pressed="${Boolean(photo.cover)}" aria-label="${photo.cover?'Current cover photo':'Set as cover photo'}: ${escape(name)}, photo ${index+1}">${photo.cover?'✓ Cover photo':'Set as cover'}</button>
      </div>
    </div>`;
  }).join('');
}

function renderPhotos() {
  updateTargets();
  categoryPhotoUploads.innerHTML = portfolioTargets().filter(target=>target.id.startsWith(categoryPrefix)).map(target=>
    `<fieldset class="category-photo-card"><legend>${escape(target.name)}</legend><div class="service-photo-editor">${inlinePhotos(target.id,target.name)}</div></fieldset>`
  ).join('');
  for (const group of services.querySelectorAll('[data-service-photos]')) {
    const service = listing.services.find(item=>item.id===group.dataset.servicePhotos);
    if (service) group.innerHTML = inlinePhotos(service.id, service.name, Boolean(service.name.trim()));
  }
  photos.innerHTML = listing.photos.map((photo,index)=>!photo.service || !listing.services.some(item=>item.id===photo.service) ? photoRow(photo,index) : '').join('');
  renderPhotoReview();
}
function photoFeedback(target) {
  return [...form.querySelectorAll('[data-upload-feedback]')].find(node=>node.dataset.uploadFeedback===target) || portfolioFeedback;
}
function syncUploadDisabled() {
  for (const input of form.querySelectorAll('[data-service-upload]')) {
    const id=input.dataset.serviceUpload;
    const service=listing.services.find(item=>item.id===id);
    input.disabled=portfolioUpload.disabled || countFor(id)>=10 || Boolean(service && !service.name.trim());
  }
}

let activePreviewTab = 'Work';
let activePreviewPhoto = 0;

function renderPreview() {
  document.querySelector('#status').textContent = listing.status === 'Under review' ? 'Submitted' : listing.status;
  const orderedPhotos = [...listing.photos].sort((a,b) => Number(b.cover) - Number(a.cover));
  activePreviewPhoto = Math.min(activePreviewPhoto, Math.max(0, orderedPhotos.length - 1));
  const photo = orderedPhotos[activePreviewPhoto];
  const carousel = photo ? `<div class="studio-carousel" role="group" aria-label="Portfolio photos">
    <img class="preview-photo" src="${escape(photo.src)}" alt="${escape(photo.alt||'Portfolio photo '+(activePreviewPhoto+1))}">
    ${orderedPhotos.length > 1 ? `<button type="button" class="studio-prev" data-preview-photo="-1" aria-label="Previous photo">‹</button>
    <button type="button" class="studio-next" data-preview-photo="1" aria-label="Next photo">›</button>
    <span class="studio-photo-count" role="status">${activePreviewPhoto + 1} / ${orderedPhotos.length}</span>` : ''}
  </div>` : '';
  const contact = [['booking','Book an appointment'], ['website','Website'], ['instagram','Instagram'], ['tiktok','TikTok'], ['phone','Phone']]
    .filter(([field]) => listing[field]?.trim())
    .map(([field,label]) => {
      const value = listing[field].trim();
      const phone = value.replace(/[^+\d]/g, '');
      const href = field === 'phone'
        ? (/^\+?[\d\s().-]+$/.test(value) && /^\+?\d{7,15}$/.test(phone) ? 'tel:' + phone : '')
        : publicLink(value,field);
      if (!href) return '';
      if (field === 'phone') return `<a href="${href}"><span>Phone</span><span>${escape(value)}</span></a>`;
      return `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer"><span style="text-decoration:underline;text-underline-offset:3px">${label}</span><span aria-hidden="true" style="text-decoration:none;font-size:1.15em">↗</span></a>`;
    }).join('');
  const enteredServices = listing.services.filter(service => service.name.trim() || service.description.trim() || service.extras.trim());
  const houseCalls = listing.locationType === 'house-calls';
  const area = (listing.area || '').trim().replace(/\s*,?\s+CA$/i,'');
  const address = salonAddress({publicProfile:listing,area});
  const note = houseCalls ? 'House calls only' : /after booking|upon booking/i.test(listing.address || '')
    ? 'Exact address shared after booking.' : 'Contact the stylist for the street address.';
  const gallery = orderedPhotos.map(photo => {
    return `<figure><img src="${escape(photo.src)}" alt="${escape(photo.alt||'Portfolio photo')}"></figure>`;
  });
  const panels = {
    Work: gallery.length ? `<div class="preview-thumbs">${gallery.join('')}</div>` : '<p>Add portfolio photos to preview your work.</p>',
    Services: enteredServices.map(service => `<details>
      <summary>${escape(service.name || 'Untitled service')}</summary>
      ${service.description ? `<p>${escape(service.description)}</p>` : ''}
      ${service.extras ? `<p><strong>Add-ons</strong><br>${escape(service.extras)}</p>` : ''}
    </details>`).join('') || '<p>Add a service to preview it here.</p>',
    Location: address
      ? `<p>${escape(address)}</p><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer">Open in Maps</a>`
      : area || houseCalls ? `<p>${escape(area)}</p><p>${note}</p>` : '<p>Add a neighborhood to preview your location.</p>',
    About: listing.bio ? `<p>${escape(listing.bio)}</p>` : '<p>Add a bio to preview it here.</p>',
    Contact: contact ? `<div class="contact-rows">${contact}</div>` : '<p>Add booking or contact details to preview them here.</p>'
  };
  preview.innerHTML = `
    ${carousel}
    <h3>${escape(listing.name || 'Your listing')}</h3>
    ${houseCalls || address || area ? `<p>${[houseCalls ? 'House calls only' : '', address || area].filter(Boolean).map(escape).join(' · ')}</p>` : ''}
    ${validPrice(listing.startingPrice) ? '<p>From $'+escape(listing.startingPrice)+'</p>' : ''}
    ${listing.clientStatus==='open'?'<p>Accepting new clients</p>':listing.clientStatus==='closed'?'<p>Existing clients only</p>':''}
    <div class="service-tags">${quickServices.filter(([,value]) => listing.serviceTags.includes(value)).map(([label]) => `<span class="tag">${escape(label)}</span>`).join('')}</div>
    <div class="profile-tabs" role="tablist" aria-label="Client profile">
      ${Object.keys(panels).map(label => `<button type="button" role="tab" id="studio-tab-${label}" aria-controls="studio-panel-${label}" aria-selected="${label === activePreviewTab}" tabindex="${label === activePreviewTab ? 0 : -1}">${label}</button>`).join('')}
    </div>
    ${Object.entries(panels).map(([label,content]) => `<div role="tabpanel" id="studio-panel-${label}" aria-labelledby="studio-tab-${label}" tabindex="0" ${label === activePreviewTab ? '' : 'hidden'}><h4>${label}</h4>${content}</div>`).join('')}`;
}

function selectPreviewTab(tab) {
  activePreviewTab = tab.textContent;
  for (const item of preview.querySelectorAll('[role="tab"]')) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  }
  tab.focus();
}

preview.addEventListener('click', event => {
  const control = event.target.closest('[data-preview-photo]');
  if (control) {
    const step = Number(control.dataset.previewPhoto);
    activePreviewPhoto = (activePreviewPhoto + step + listing.photos.length) % listing.photos.length;
    renderPreview();
    preview.querySelector('[data-preview-photo="' + step + '"]').focus({preventScroll:true});
    return;
  }
  const tab = event.target.closest('[role="tab"]');
  if (tab) selectPreviewTab(tab);
});

preview.addEventListener('keydown', event => {
  if (event.target.getAttribute('role') !== 'tab') return;
  const tabs = [...preview.querySelectorAll('[role="tab"]')];
  const index = tabs.indexOf(event.target);
  const targets = {ArrowRight:(index + 1) % tabs.length, ArrowLeft:(index + tabs.length - 1) % tabs.length, Home:0, End:tabs.length - 1};
  if (!(event.key in targets)) return;
  event.preventDefault();
  selectPreviewTab(tabs[targets[event.key]]);
});

function syncLocationFields() {
  const houseCalls = listing.locationType === 'house-calls';
  document.querySelector('#studio-address').hidden = houseCalls;
  form.elements.address.disabled = houseCalls;
  document.querySelector('#area-label').textContent = houseCalls ? 'Service area *' : 'Neighborhood *';
  form.elements.area.placeholder = houseCalls ? 'West Adams, Culver City, and nearby areas' : 'West Adams';
}

function refresh() {
  listing.status = 'Draft';
  delete listing.submissionRequestId;
  draftState.textContent = 'Unsaved changes';
  if (form.querySelector('.studio-field-error:not([hidden])')) validateListing();
  feedback.textContent = '';
  renderPreview();
}

form.addEventListener('input', event => {
  const input = event.target;
  if (input.dataset.alt !== undefined) {listing.photos[input.dataset.alt].alt = input.value; if(input.value.trim())input.removeAttribute("aria-invalid"); const reviewImage=document.querySelectorAll('#photo-review-grid img')[Number(input.dataset.alt)]; if(reviewImage)reviewImage.alt=input.value.trim()||'Portfolio photo '+(Number(input.dataset.alt)+1);}
  else if (fields.includes(input.name)) {
    listing[input.name] = input.value;
    if (input.name === 'locationType') syncLocationFields();
  }
  else if (input.dataset.field) {
    listing.services[input.closest('fieldset').dataset.service][input.dataset.field] = input.value;
    if (input.dataset.field === 'name') renderPhotos();
  } else return;
  refresh();
});

form.addEventListener('change', event => {
  const index = event.target.dataset.photoService;
  if (index === undefined) return;
  if(portfolioUpload.disabled || (event.target.value !== (listing.photos[index].service||'') && countFor(event.target.value)>=10)){
    event.target.value=listing.photos[index].service||'';
    photoFeedback(listing.photos[index].service||'').textContent=portfolioUpload.disabled ? 'Wait for uploads to finish.' : 'That service already has 10 photos. Remove one first.';
    return;
  }
  listing.photos[index].service = materializeTarget(event.target.value);
  renderPhotos();
  form.querySelector('[data-photo-service="'+index+'"]')?.focus({preventScroll:true});
  photoFeedback(listing.photos[index].service||'').textContent='Photo moved.';
  refresh();
});

document.querySelectorAll('#add-service,[data-preset]').forEach(control=>control.addEventListener('click', () => {
  const preset=control.dataset.preset||'';
  listing.services.push({id: crypto.randomUUID(), name:preset, description:'', extras:''});
  renderServices();
  renderPhotos();
  destination.value=listing.services.at(-1).id;
  services.lastElementChild.querySelector('input').focus();
  refresh();
}));

form.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {removeService, removePhoto, cover, editService, saveService} = button.dataset;
  const reviewChoice=Boolean(button.closest('#photo-review-grid'));
  const removedPhotoTarget = removePhoto !== undefined ? listing.photos[removePhoto]?.service || '' : '';
  if (editService !== undefined) {
    listing.services[editService].saved = false;
    renderServices();
    renderPhotos();
    services.children[editService].querySelector('input').focus();
    return;
  }
  if (saveService !== undefined) {
    const service = listing.services[saveService];
    const name = button.closest('fieldset').querySelector('input');
    if (!service.name.trim()) {
      feedback.textContent = 'Enter a service name before saving.';
      name.focus();
      return;
    }
    service.saved = true;
    if (!await save('Draft', 'Service saved in this browser.')) {
      service.saved = false;
      return;
    }
    renderServices();
    renderPhotos();
    services.children[saveService].querySelector('[data-edit-service]').focus();
    return;
  }
  if (removeService !== undefined) {
    if(portfolioUpload.disabled || countFor('')+countFor(listing.services[removeService].id)>10){
      feedback.textContent='Finish uploads and move photos so the general portfolio will have at most 10 photos.';
      return;
    }
    const [removed] = listing.services.splice(Number(removeService), 1);
    for (const photo of listing.photos) if (photo.service === removed.id) photo.service = '';
    renderServices();
  } else if (removePhoto !== undefined) {
    const [removed] = listing.photos.splice(Number(removePhoto), 1);
    if (removed.cover && listing.photos.length) listing.photos[0].cover = true;
  } else if (cover !== undefined) {
    activePreviewPhoto = 0;
    listing.photos.forEach((photo, index) => { photo.cover = index === Number(cover); });
  } else return;
  renderPhotos();
  refresh();
  if(cover!==undefined) (reviewChoice ? document.querySelector('#photo-review-grid') : form).querySelector('[data-cover="'+cover+'"]')?.focus({preventScroll:true});
  if(removePhoto!==undefined) {
    const group = [...form.querySelectorAll('[data-service-upload]')].find(input=>input.dataset.serviceUpload===removedPhotoTarget);
    const nextPhoto = listing.photos.findIndex(photo=>(photo.service||'')===removedPhotoTarget);
    (form.querySelector('[data-remove-photo="'+nextPhoto+'"]') || group || portfolioUpload).focus();
  }
  if(removeService!==undefined) document.querySelector('#add-service').focus();
});

const portfolioUpload = document.querySelector('#upload');
const portfolioFeedback = document.querySelector('#portfolio-feedback');

async function decodePortfolioImage(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

form.addEventListener('change', event => {
  const input=event.target;
  if (input !== portfolioUpload && input.dataset.serviceUpload === undefined) return;
  const inline = input !== portfolioUpload;
  const target = inline ? input.dataset.serviceUpload : destination.value;
  const files = Array.from(input.files || []);
  input.value = '';
  if (files.length) uploadPhotos(target, files, inline);
});

async function uploadPhotos(target, files, inline) {
  if (portfolioUpload.disabled) return;
  const initialTarget=target;
  destination.disabled = portfolioUpload.disabled = true;
  syncUploadDisabled();
  (inline ? photoFeedback(target) : portfolioFeedback).textContent = 'Preparing photos…';
  let added = 0;
  let failed = 0;
  let limitReached = false;

  try {
    for (const file of files) {
      if (countFor(target) >= 10) {
        limitReached = true;
        break;
      }
      try {
        const image = await decodePortfolioImage(file);
        const canvas = document.createElement('canvas');
        try {
          const scale = Math.min(1, 800 / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        } finally {
          image.close?.();
        }
        const src=canvas.toDataURL('image/jpeg', .76);
        target=materializeTarget(target);
        listing.photos.push({src, cover:!listing.photos.length, service:target});
        added++;
      } catch {
        failed++;
      }
    }

    if (added) {
      renderPhotos();
      destination.value=target;
      refresh();
    }
    const messages = [];
    if (added) messages.push(`Added ${added} ${added === 1 ? 'photo' : 'photos'}.`);
    if (failed) messages.push(`${failed} ${failed === 1 ? 'photo couldn’t' : 'photos couldn’t'} be opened. Try JPEG, PNG, or WebP.`);
    if (limitReached) messages.push('You can add up to 10 photos per service. Extra files were skipped.');
    (inline ? photoFeedback(added ? target : initialTarget) : portfolioFeedback).textContent = messages.join(' ');
  } finally {
    portfolioUpload.value = '';
    destination.disabled = portfolioUpload.disabled = false;
    syncUploadDisabled();
    if (inline && added) {
      const firstNewPhoto=listing.photos.findIndex(photo=>(photo.service||'')===target && !photo.alt);
      form.querySelector('[data-alt="'+firstNewPhoto+'"]')?.focus();
    }
  }
}

async function save(status, message) {
  if (portfolioUpload.disabled) {
    feedback.textContent = 'Wait for your portfolio photos to finish processing, then try again.';
    return false;
  }
  try {
    if (new Blob([JSON.stringify(listing)]).size > 15990000) {
      feedback.textContent = 'This listing exceeds 16 MB. Reduce photo sizes before saving.';
      return false;
    }
    await draft(store=>store.put({...listing,status},key));
    localStorage.removeItem(key);
    listing.status = status;
    draftState.textContent = status === 'Under review' ? 'Last submitted version saved on this device.' : 'Draft saved on this device.';
    renderPreview();
    feedback.textContent = message;
    return true;
  } catch {
    feedback.textContent = 'This browser couldn’t save the listing. Try removing a photo or freeing browser storage.';
    return false;
  }
}

document.querySelector('#save').addEventListener('click', () => {
  save(listing.status, '');
});
function validPrice(value){
  return /^[0-9]{1,5}(?:\.[0-9]{1,2})?$/.test(value) && Number(value)>0;
}
function validateListing() {
  const errors = [
    ['name-error', form.elements.name, listing.name?.trim() ? '' : 'Enter your stylist or business name.'],
    ['area-error', form.elements.area, listing.area?.trim() ? '' : listing.locationType === 'house-calls' ? 'Enter your service area.' : 'Enter your neighborhood.'],
    ['price-error', form.elements.startingPrice, !listing.startingPrice || validPrice(listing.startingPrice) ? '' : 'Enter a positive amount up to 99999.99 without a dollar sign.'],
    ['services-error', serviceTags.querySelector('button'), listing.serviceTags.length || listing.services.some(service => service.name.trim()) ? '' : 'Choose a service category or add a named service.']
  ];
  for (const [id, control, message] of errors) {
    const error = document.getElementById(id);
    error.textContent = message;
    error.hidden = !message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }
  return errors.find(([, , message]) => message)?.[1];
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const firstError = validateListing();
  if (firstError) {
    firstError.focus();
    firstError.scrollIntoView({block:'center'});
    return;
  }
  const missing=listing.photos.findIndex(photo=>!photo.alt?.trim());
  if(missing!==-1){
    const input=form.querySelector('[data-alt="'+missing+'"]');
    input.setAttribute('aria-invalid','true');
    photoFeedback(listing.photos[missing].service||'').textContent='Describe photo '+(missing+1)+' before submitting your listing.';
    input.focus();return;
  }
  listing.submissionRequestId ||= crypto.randomUUID();
  if (await save('Draft', '')) {
    document.dispatchEvent(new CustomEvent('studio-request-verification', {detail: structuredClone(listing)}));
  }
});

document.addEventListener('studio-verified-submission', () => {
  save('Under review', '');
  feedback.textContent = 'Your listing was submitted for review.';
  const statusLink = document.querySelector('#view-submission-status');
  statusLink.hidden = false;
  statusLink.focus();
});

document.addEventListener('studio-load-submission', event => {
  if (listing.status === 'Draft' && (listing.name || listing.photos.length || listing.services.length || listing.serviceTags.length) &&
      !window.confirm('Open your submitted listing? This replaces the draft currently in the editor.')) return;
  listing = {services:[], photos:[], serviceTags:[], ...event.detail, status:'Draft'};
  for (const field of fields) form.elements[field].value = listing[field] || '';
  for (const button of serviceTags.querySelectorAll('[data-category]')) {
    button.setAttribute('aria-pressed', String(listing.serviceTags.includes(button.dataset.category)));
  }
  activePreviewPhoto = 0;
  syncLocationFields();
  renderServices();
  renderPhotos();
  refresh();
  form.elements.name.focus();
  form.elements.name.scrollIntoView({block:'center'});
});

syncLocationFields();
renderServices();
renderPhotos();
renderPreview();
