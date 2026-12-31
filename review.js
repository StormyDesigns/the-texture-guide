import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const supabase = createClient(
  'https://vtjhmxihlzvyetrfngpq.supabase.co',
  'sb_publishable_6CJ8o-1laBy1h-c1TuhaFA_1fKBLIqo',
  {auth:{storageKey:'texture-guide-review-session'}}
);
const $ = selector => document.querySelector(selector);
const form = $('#sign-in');
const queue = $('#queue');
const signOut = $('#sign-out');
const message = $('#message');
const list = $('#submissions');
const feedbackDialog = $('#feedback-dialog');
const feedbackNote = $('#feedback-note');
const feedbackSave = $('#feedback-save');
const feedbackCancel = $('#feedback-cancel');
const emailDraft = $('#decision-email');
let feedbackRow;
let savingFeedback = false;
const filter = $('#status-filter');
const codeStep = $('#code-step');
const send = $('#send-code');
const statuses = {pending:'Pending',approved:'Approved',declined:'Changes requested'};
let requestedEmail;
let submissions = [];

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function contactLink(value, kind) {
  const text = value.trim();
  let href;
  if (kind === 'email' && /^[^\s@?#]+@[^\s@?#]+$/.test(text)) {
    href = 'mailto:' + encodeURIComponent(text).replace('%40', '@');
  } else if (kind === 'phone' && /^\+?[\d().\s-]+$/.test(text) && /\d/.test(text)) {
    href = 'tel:' + text.replace(/[^\d+]/g, '');
  } else if (kind === 'web' || kind === 'instagram' || kind === 'tiktok') {
    const handle = text.match(/^@([a-z\d._]+)$/i);
    const destination = handle && kind !== 'web'
      ? (kind === 'instagram' ? 'https://www.instagram.com/' : 'https://www.tiktok.com/@') + handle[1]
      : text;
    try {
      const url = new URL(destination.startsWith('www.') ? 'https://' + destination : destination);
      if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) href = url.href;
    } catch {
      return null;
    }
  }
  if (!href) return null;
  const link = element('a', value);
  link.href = href;
  if (href.startsWith('http')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
}

function fields(values) {
  const list = document.createElement('dl');
  list.className = 'submission-fields';
  for (const [label, value, kind] of values) {
    if (typeof value !== 'string' || !value.trim()) continue;
    const detail = document.createElement('dd');
    detail.append(contactLink(value, kind) ?? value);
    list.append(element('dt', label), detail);
  }
  return list;
}

function group(parent, title, content, wide = false) {
  if (!content.childElementCount && !content.textContent.trim()) return;
  const section = document.createElement('section');
  section.className = 'submission-group' + (wide ? ' submission-group-wide' : '');
  section.append(element('h3', title), content);
  parent.append(section);
}

function submissionCard(row, sample = false) {
  const article = document.createElement('article');
  article.className = 'submission-card';
  const listing = row.listing;
  const meta = document.createElement('div');
  meta.className = 'submission-meta';
  const badge = element('span', sample ? 'Example submission' : statuses[row.review_status]);
  badge.className = 'submission-badge';
  badge.dataset.status = sample ? 'sample' : row.review_status;
  meta.append(badge);
  if (!sample) meta.append(element('span', 'Submitted ' + new Date(row.submitted_at).toLocaleDateString()));
  article.append(element('h2', listing.name), meta, fields([['Applicant email', row.email, 'email']]));

  const details = document.createElement('details');
  details.className = 'submission-details';
  details.append(element('summary', 'View submission'));
  details.open = sample;
  const groups = document.createElement('div');
  groups.className = 'submission-groups';

  const profile = document.createElement('div');
  const locationType = { 'house-calls':'House calls only', '':'Studio or salon' }[listing.locationType] ?? listing.locationType;
  const location = fields([['Neighborhood', listing.area], ['Appointment location', locationType], ['Address', listing.address], ['Starting price (USD)', listing.startingPrice], ['New clients', listing.clientStatus==='open'?'Accepting new clients':listing.clientStatus==='closed'?'Existing clients only':'']]);
  if (location.childElementCount) profile.append(location);
  if (typeof listing.bio === 'string' && listing.bio.trim()) {
    profile.append(element('h4', 'About the stylist'), element('p', listing.bio));
  }
  group(groups, 'Profile & location', profile);
  group(groups, 'Booking & contact', fields([
    ['Booking', listing.booking, 'web'], ['Website', listing.website, 'web'],
    ['Instagram', listing.instagram, 'instagram'], ['TikTok', listing.tiktok, 'tiktok'],
    ['Phone', listing.phone, 'phone']
  ]));

  const services = document.createElement('div');
  const tags = Array.isArray(listing.serviceTags)
    ? listing.serviceTags.filter(tag => typeof tag === 'string' && tag.trim())
    : [];
  if (tags.length) {
    const tagList = document.createElement('ul');
    tagList.className = 'submission-tags';
    for (const tag of tags) tagList.append(element('li', tag));
    services.append(tagList);
  }
  for (const service of Array.isArray(listing.services) ? listing.services : []) {
    if (typeof service?.name !== 'string' || !service.name.trim()) continue;
    const card = document.createElement('div');
    card.className = 'submission-service';
    card.append(element('h4', service.name));
    const description = fields([['What’s included', service.description], ['Add-ons', service.extras]]);
    if (description.childElementCount) card.append(description);
    services.append(card);
  }
  group(groups, 'Services', services, true);

  const photos = document.createElement('div');
  photos.className = 'review-photos';
  for (const photo of Array.isArray(listing.photos) ? listing.photos : []) {
    if (typeof photo?.src !== 'string' || (!sample && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo.src))) continue;
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = 'Submitted portfolio photo';
    img.src = photo.src;
    photos.append(img);
  }
  group(groups, 'Portfolio photos', photos, true);
  details.append(groups);
  article.append(details);
  return article;
}

const example = {
  email:'appointments@example.com',
  listing:{
    name:'Juniper Curl Studio',
    area:'West Adams',
    locationType:'Studio or salon',
    address:'123 Example Ave, Los Angeles, CA',
    bio:'I specialize in curl-by-curl cuts and wash-and-go styling. Each first visit starts with a consultation about your routine and the shape you want.',
    booking:'https://example.com/book',
    website:'https://example.com',
    instagram:'@juniper.example',
    tiktok:'@juniper.example',
    phone:'(323) 555-0142',
    serviceTags:['Curly cuts','Wash n go'],
    services:[
      {name:'Curly cut',description:'Consultation, dry shaping, cleanse, and styling.',extras:'Deep conditioning treatment'},
      {name:'Wash and go',description:'Cleanse, detangle, style, and dry.'}
    ],
    photos:[{src:'/launch-assets/curly-portrait.webp'},{src:'/launch-assets/natural.jpg'}]
  }
};
$('#sample-card').append(submissionCard(example, true));

function prepareEmail(row, note = '') {
  const approved = row.review_status === 'approved';
  const subject = approved ? 'Your Texture Guide listing was approved' : 'An update on your Texture Guide submission';
  const paragraphs = [
    'Hi ' + row.listing.name + ' team,',
    approved
      ? 'Your listing has been approved for The Texture Guide. Thank you for sharing your work with us. I’ll follow up with your listing link once it’s live.'
      : 'Thank you for submitting your listing to The Texture Guide. We weren’t able to approve it at this time.'
  ];
  if (!approved && note) paragraphs.push(note, 'Once you’ve made those updates, you’re welcome to submit your listing again.');
  paragraphs.push('Best,\nStormy\nThe Texture Guide');
  const link = $('#email-draft');
  link.href = 'mailto:' + encodeURIComponent(row.email).replace(/%40/g, '@')
    + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(paragraphs.join('\n\n'));
  emailDraft.hidden = false;
  link.focus();
}

async function saveDecision(row, status, note = '') {
  const {data, error} = await supabase.rpc('save_texture_guide_review', {
    submission_id: row.stylist_id, new_status: status, submitted_version: row.submitted_at, note
  });
  if (error || !data) {
    message.textContent = 'The review could not be saved. Reloading the queue to show the latest submission.';
    await loadQueue(false);
    return false;
  }
  row.review_status = status;
  row.review_note = status === 'declined' ? note : '';
  message.textContent = row.listing.name + ' · ' + statuses[status];
  emailDraft.hidden = true;
  render();
  return true;
}

function openFeedback(row) {
  feedbackRow = row;
  feedbackNote.value = row.review_note || '';
  const declined = row.review_status === 'declined';
  $('#feedback-title').textContent = declined ? 'Update reviewer feedback' : 'Request changes';
  feedbackSave.textContent = declined ? 'Save feedback and prepare email' : 'Request changes and prepare email';
  feedbackDialog.showModal();
  feedbackNote.focus();
}

feedbackCancel.addEventListener('click', () => feedbackDialog.close());
feedbackDialog.addEventListener('cancel', event => {
  if (savingFeedback) event.preventDefault();
});
$('#feedback-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (savingFeedback || !feedbackRow) return;
  const row = feedbackRow;
  const note = feedbackNote.value.trim();
  savingFeedback = true;
  feedbackSave.disabled = feedbackCancel.disabled = true;
  try {
    const saved = await saveDecision(row, 'declined', note);
    feedbackDialog.close();
    if (saved) prepareEmail(row, note);
  } finally {
    savingFeedback = false;
    feedbackSave.disabled = feedbackCancel.disabled = false;
  }
});

function updateCounts() {
  const counts = {pending:0, approved:0, declined:0};
  for (const row of submissions) {
    if (Object.hasOwn(counts, row.review_status)) counts[row.review_status]++;
  }
  $('#count-all').textContent = submissions.length;
  for (const [status, count] of Object.entries(counts)) $('#count-' + status).textContent = count;
}

function render() {
  updateCounts();
  const rows = submissions.filter(row => filter.value === 'all' || row.review_status === filter.value);
  list.replaceChildren();
  if (!rows.length) list.append(element('p', 'No submissions match this status.'));
  for (const row of rows) {
    const article = submissionCard(row);
    const actions = document.createElement('div');
    actions.className = 'review-actions';
    for (const [status, label] of Object.entries({approved:'Approve', declined:'Request changes', pending:'Return to pending'})) {
      if (status === row.review_status) continue;
      const button = element('button', label);
      button.className = 'button' + (status === 'approved' ? ' primary' : '');
      button.addEventListener('click', async () => {
        if (status === 'declined') {
          openFeedback(row);
          return;
        }
        for (const control of actions.children) control.disabled = true;
        try {
          if (await saveDecision(row, status) && status === 'approved') prepareEmail(row);
        } finally {
          for (const control of actions.children) control.disabled = false;
        }
      });
      actions.append(button);
    }
    if (row.review_status !== 'pending') {
      const draft = element('button', row.review_status === 'declined' ? 'Update feedback and draft email' : 'Draft approval email');
      draft.className = 'button';
      draft.addEventListener('click', () => row.review_status === 'declined' ? openFeedback(row) : prepareEmail(row));
      actions.append(draft);
    }
    article.append(actions);
    list.append(article);
  }
}

async function loadQueue(showMessage = true) {
  const {data, error} = await supabase.rpc('list_texture_guide_reviews');
  if (error) {
    queue.hidden = true;
    message.textContent = error.code === '42501' ? 'This account does not have review access.' : 'The review queue couldn’t load. Refresh to retry.';
    return;
  }
  submissions = data;
  queue.hidden = false;
  if (showMessage) message.textContent = '';
  render();
}

async function showSession(session) {
  form.hidden = Boolean(session);
  signOut.hidden = !session;
  if (session) await loadQueue();
  else {
    queue.hidden = true;
    emailDraft.hidden = true;
    $('#email-draft').removeAttribute('href');
    submissions = [];
    updateCounts();
    list.replaceChildren();
    codeStep.hidden = true;
    form.reset();
    requestedEmail = undefined;
  }
}

form.elements.email.addEventListener('input', () => {
  requestedEmail = undefined;
  form.elements.code.value = '';
  codeStep.hidden = true;
});
send.addEventListener('click', async () => {
  if (!form.elements.email.reportValidity()) return;
  const email = form.elements.email.value.trim();
  send.disabled = true;
  form.elements.email.readOnly = true;
  const {error} = await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:false}});
  send.disabled = false;
  form.elements.email.readOnly = false;
  message.textContent = error ? 'Unable to send a code. Check the address and try again.' : 'Check your inbox for your eight-digit sign-in code.';
  if (!error) {
    requestedEmail = email;
    codeStep.hidden = false;
    form.elements.code.focus();
  }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!requestedEmail) return;
  const {data,error} = await supabase.auth.verifyOtp({email:requestedEmail,token:form.elements.code.value,type:'email'});
  if (error) message.textContent = 'The code could not be verified. Check it or request a new one.';
  else await showSession(data.session);
});
signOut.addEventListener('click', async () => {
  const {error} = await supabase.auth.signOut({scope:'local'});
  if (error) message.textContent = 'Sign-out failed. Please try again.';
  else {
    message.textContent = '';
    await showSession(null);
  }
});
filter.addEventListener('change', render);
const {data} = await supabase.auth.getSession();
await showSession(data.session);
