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

function render() {
  const rows = submissions.filter(row => filter.value === 'all' || row.review_status === filter.value);
  list.replaceChildren();
  if (!rows.length) list.append(element('p', 'No submissions match this status.'));
  for (const row of rows) {
    const article = document.createElement('article');
    const listing = row.listing;
    article.append(element('h2', listing.name), element('p', statuses[row.review_status] + ' · ' + new Date(row.submitted_at).toLocaleDateString()));
    paragraph(article, 'Email', row.email);
    const details = document.createElement('details');
    details.append(element('summary', 'View submission'));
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
      if (typeof photo?.src !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo.src)) continue;
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = 'Submitted portfolio photo';
      img.src = photo.src;
      photos.append(img);
    }
    if (photos.childElementCount) details.append(photos);
    article.append(details);
    const actions = document.createElement('div');
    actions.className = 'review-actions';
    for (const [status, label] of Object.entries({approved:'Approve', declined:'Decline', pending:'Return to pending'})) {
      if (status === row.review_status) continue;
      const button = element('button', label);
      button.className = 'button' + (status === 'approved' ? ' primary' : '');
      button.addEventListener('click', async () => {
        for (const control of actions.children) control.disabled = true;
        const {data, error} = await supabase.rpc('review_texture_guide_submission', {
          submission_id: row.stylist_id, new_status: status, submitted_version: row.submitted_at
        });
        if (error || !data) {
          message.textContent = 'The review could not be saved. Reloading the queue to show the latest submission.';
          await loadQueue(false);
          for (const control of actions.children) control.disabled = false;
          return;
        }
        row.review_status = status;
        message.textContent = listing.name + ' · ' + statuses[status];
        render();
      });
      actions.append(button);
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
