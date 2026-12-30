const form = document.querySelector('#studio-sign-in');
const email = form.elements.email;
const code = form.elements.code;
const send = document.querySelector('#send-code');
const step = document.querySelector('#code-step');
const signOut = document.querySelector('#studio-sign-out');
const feedback = document.querySelector('#auth-feedback');
let requestedEmail;
let client;
let pendingListing;
let saving = false;
const dialog = document.querySelector('#studio-auth');
const listingStatus = document.querySelector('#listing-status');
const statusLogin = document.querySelector('#listing-status-login');
const statusRefresh = document.querySelector('#listing-status-refresh');
const statusSignOut = document.querySelector('#listing-status-sign-out');
let statusRequest = 0;
let submittedListing;
const reviewNote = document.querySelector('#listing-review-note');
const editSubmission = document.querySelector('#edit-submission');

const removeListing = document.createElement('button');
removeListing.type='button';
removeListing.hidden=true;
removeListing.textContent='Delete listing permanently';
statusSignOut.after(removeListing);
let version, statusUser;
removeListing.addEventListener('click',async()=>{
  if(!submittedListing || !statusUser || !version) return;
  const owner=statusUser, stamp=version;
  if(!confirm('Permanently delete “'+submittedListing.name+'”, including its photos, services, review history and the Studio draft on this browser? This cannot be undone. Your login and separate newsletter signup will remain.')) return;
  removeListing.disabled=true;
  try {
    const {data,error}=await client.rpc('delete_my_texture_listing',{expected_owner:owner,expected_version:stamp});
    if(error || data!==true) throw Error();
    ++statusRequest;
    pendingListing=undefined;
    clearReviewDetails();
    try { await window.clearTextureDraft(); }
    catch { alert('Listing deleted. Clear this browser’s site data to remove any remaining local draft.'); }
    location.replace('/studio/?deleted=1');
  } catch {
    listingStatus.textContent='Deletion could not be confirmed. Refresh status before trying again.';
    removeListing.disabled=false;
  }
});
if(new URLSearchParams(location.search).has('deleted')){
  history.replaceState(null,'',location.pathname);
  alert('Your listing has been deleted.');
}
function clearReviewDetails() {
  removeListing.hidden=true;
  version=undefined;
  submittedListing = undefined;
  reviewNote.hidden = editSubmission.hidden = true;
}

editSubmission.addEventListener('click', () => {
  if (submittedListing) document.dispatchEvent(new CustomEvent('studio-load-submission', {detail:structuredClone(submittedListing)}));
});

async function refreshListingStatus(){
  const request = ++statusRequest;
  clearReviewDetails();
  listingStatus.textContent = 'Checking submission status…';
  statusRefresh.disabled = true;
  const {data, error} = await client.rpc('get_my_texture_guide_submission');
  if (request !== statusRequest) return;
  statusRefresh.disabled = false;
  if (error) {
    listingStatus.textContent = 'We couldn’t load your submission status. Please try again.';
    return;
  }
  const submission = data?.[0];
  if (!submission) {
    listingStatus.textContent = 'You haven’t submitted a listing yet.';
    return;
  }
  const state = {pending:'Under review', approved:'Approved', declined:'Changes requested'}[submission.status];
  const date = new Date(submission.submitted_at).toLocaleDateString(undefined, {dateStyle:'medium'});
  listingStatus.textContent = (state || 'Status unavailable') + ' · Submitted ' + date;
  submittedListing = submission.listing;
  version=submission.submitted_at;
  removeListing.hidden=!submittedListing;
  reviewNote.textContent = submission.review_note || '';
  reviewNote.hidden = submission.status !== 'declined' || !submission.review_note;
  editSubmission.textContent = submission.status === 'declined' ? 'Edit and resubmit' : 'Edit submitted listing';
  editSubmission.hidden = !submittedListing;
}
const close = document.querySelector('#close-auth');
const retry = document.querySelector('#retry-submission');
const authDescription = document.querySelector('#studio-auth-description');
const destination = document.querySelector('#code-destination');
const title = document.querySelector('#studio-auth-title');

async function finishSubmission() {
  if (!pendingListing) {
    dialog.close();
    document.querySelector('#listing-status-title')?.focus({preventScroll:true});
    return;
  }
  if (saving) return;
  saving = true;
  close.disabled = true;
  retry.hidden = true;
  feedback.textContent = 'Submitting your listing…';
  try {
    const {error} = await client.rpc('submit_texture_guide_listing', {listing: pendingListing});
    if (error) throw error;
    pendingListing = undefined;
    dialog.close();
    document.dispatchEvent(new Event('studio-verified-submission'));
    void refreshListingStatus();
  } catch {
    feedback.textContent = 'We couldn’t confirm your submission. Your draft is saved on this device. Try submitting again.';
    retry.textContent = 'Try submitting again';
    retry.hidden = false;
    retry.focus();
  } finally {
    close.disabled = false;
    saving = false;
  }
}

close.addEventListener('click', () => dialog.close());
retry.addEventListener('click', finishSubmission);
dialog.addEventListener('cancel', event => {
  if (saving) event.preventDefault();
});

async function openAuth(listing) {
  pendingListing = listing;
  retry.hidden = true;
  title.textContent = listing ? 'Verify your email to submit' : 'Stylist login';
  authDescription.textContent = listing ? 'Your draft is saved on this device. Verify your email to submit it for review.' : 'Sign in to check your submission. Local drafts stay in the browser where you saved them.';
  if (!dialog.open) dialog.showModal();
  if (!listing || !client) return;
  const {data} = await client.auth.getSession();
  if (dialog.open && pendingListing === listing && data.session) {
    feedback.textContent = 'Signed in as ' + data.session.user.email + '.';
    retry.textContent = 'Submit listing';
    retry.hidden = false;
    retry.focus();
  }
}

document.addEventListener('studio-request-verification', event => openAuth(event.detail));
statusLogin.addEventListener('click', () => openAuth());
statusRefresh.addEventListener('click', refreshListingStatus);
statusSignOut.addEventListener('click', async () => {
  const {error} = await client.auth.signOut({scope:'local'});
  if (error) listingStatus.textContent = 'Sign-out failed. Please try again.';
  else document.querySelector('#listing-status-title')?.focus({preventScroll:true});
});
if (new URLSearchParams(location.search).has('login')) openAuth();

try {
  const {createClient} = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm');
  client = createClient(
    'https://vtjhmxihlzvyetrfngpq.supabase.co',
    'sb_publishable_6CJ8o-1laBy1h-c1TuhaFA_1fKBLIqo'
  );


  client.auth.onAuthStateChange((_event, session) => {
    form.hidden = Boolean(session);
    signOut.hidden = !session;
    if (session) feedback.textContent = 'Signed in as ' + session.user.email + '. Drafts are currently saved in this browser.';
    statusLogin.hidden = Boolean(session);
    statusRefresh.hidden = statusSignOut.hidden = !session;
    const userId = session?.user.id;
    if (!userId) {
      ++statusRequest;
      clearReviewDetails();
      listingStatus.textContent = 'Log in to view your submission status and reviewer feedback.';
    } else if (userId !== statusUser) {
      listingStatus.textContent = 'Checking submission status…';
      setTimeout(() => { if (statusUser === userId) void refreshListingStatus(); }, 0);
    }
    statusUser = userId;
  });

  email.addEventListener('input', () => {
    requestedEmail = undefined;
    code.value = '';
    code.disabled = true;
    step.hidden = true;
    send.textContent = 'Send code';
  });

  document.querySelector('#change-code-email').addEventListener('click', () => {
    email.dispatchEvent(new Event('input'));
    feedback.textContent = 'Enter the email address where you’d like to receive the code.';
    email.focus();
    email.select();
  });

  send.addEventListener('click', async () => {
    if (!email.reportValidity()) return;
    const address = email.value.trim();
    send.disabled = true;
    email.readOnly = true;
    feedback.textContent = 'Requesting sign-in email…';
    try {
      const {error} = await client.auth.signInWithOtp({email: address, options:{shouldCreateUser:Boolean(pendingListing)}});
      if (error) throw error;
      requestedEmail = address;
      destination.textContent = 'Code sent to ' + address;
      step.hidden = false;
      code.disabled = false;
      send.textContent = 'Resend code';
      feedback.textContent = 'Check your inbox for the sign-in email.';
      code.focus();
    } catch (error) {
      feedback.textContent = error.message || 'Unable to request a code. Try again.';
    } finally {
      email.readOnly = false;
      send.disabled = false;
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!requestedEmail || !code.reportValidity()) return;
    const button = step.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const {error} = await client.auth.verifyOtp({email: requestedEmail, token: code.value, type:'email'});
      if (error) throw error;
      code.value = '';
      if (dialog.open) finishSubmission();
    } catch (error) {
      feedback.textContent = error.code === 'otp_expired' ? 'This code is invalid or expired. Check the code or request a new one.' : 'We couldn’t verify this code. Check the code or request a new one.';
    } finally {
      button.disabled = false;
    }
  });

  signOut.addEventListener('click', async () => {
    const {error} = await client.auth.signOut();
    feedback.textContent = error ? error.message : 'Signed out.';
    if (!error) email.dispatchEvent(new Event('input'));
  });
} catch {
  send.disabled = true;
  feedback.textContent = 'Sign-in couldn’t load. Refresh this page to try again.';
}
