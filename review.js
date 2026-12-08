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
const statuses = {pending:'Pending',approved:'Approved',declined:'Declined'};
let requestedEmail;
let submissions = [];

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function paragraph(parent, label, value) {
  if (typeof value === 'string' && value.trim()) parent.append(element('p', label + ' · ' + value));
}

function submissionCard(row, sample = false) {
  const article = document.createElement('article');
  const listing = row.listing;
  article.append(element('h2', listing.name), element('p', sample ? 'Example submission' : statuses[row.review_status] + ' · ' + new Date(row.submitted_at).toLocaleDateString()));
  paragraph(article, 'Email', row.email);
  const details = document.createElement('details');
  details.append(element('summary', 'View submission'));
  details.open = sample;
  for (const [label, key] of Object.entries({Neighborhood:'area', 'Appointment location':'locationType', Address:'address', About:'bio', Booking:'booking', Website:'website', Instagram:'instagram', TikTok:'tiktok', Phone:'phone'})) {
    paragraph(details, label, listing[key]);
  }
  if (Array.isArray(listing.serviceTags)) paragraph(details, 'Service categories', listing.serviceTags.filter(tag => typeof tag === 'string').join(', '));
  for (const service of Array.isArray(listing.services) ? listing.services : []) {
    paragraph(details, 'Service', service?.name);
    paragraph(details, 'Included', service?.description);
    paragraph(details, 'Add-ons', service?.extras);
  }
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
  if (photos.childElementCount) details.append(photos);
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
    photos:[{src:'launch-assets/curly-portrait.webp'},{src:'launch-assets/natural.jpg'}]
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

async function saveDecision(row, status) {
  const {data, error} = await supabase.rpc('review_texture_guide_submission', {
    submission_id: row.stylist_id, new_status: status, submitted_version: row.submitted_at
  });
  if (error || !data) {
    message.textContent = 'The review could not be saved. Reloading the queue to show the latest submission.';
    await loadQueue(false);
    return false;
  }
  row.review_status = status;
  message.textContent = row.listing.name + ' · ' + statuses[status];
  emailDraft.hidden = true;
  render();
  return true;
}

function openFeedback(row) {
  feedbackRow = row;
  feedbackNote.value = '';
  const declined = row.review_status === 'declined';
  $('#feedback-title').textContent = declined ? 'Draft feedback email' : 'Decline with feedback';
  feedbackSave.textContent = declined ? 'Prepare email draft' : 'Save decline';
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
    const saved = row.review_status === 'declined' || await saveDecision(row, 'declined');
    feedbackDialog.close();
    if (saved) prepareEmail(row, note);
  } finally {
    savingFeedback = false;
    feedbackSave.disabled = feedbackCancel.disabled = false;
  }
});

function render() {
  const rows = submissions.filter(row => filter.value === 'all' || row.review_status === filter.value);
  list.replaceChildren();
  if (!rows.length) list.append(element('p', 'No submissions match this status.'));
  for (const row of rows) {
    const article = submissionCard(row);
    const actions = document.createElement('div');
    actions.className = 'review-actions';
    for (const [status, label] of Object.entries({approved:'Approve', declined:'Decline', pending:'Return to pending'})) {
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
      const draft = element('button', row.review_status === 'declined' ? 'Draft feedback email' : 'Draft approval email');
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
