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
const close = document.querySelector('#close-auth');
const retry = document.querySelector('#retry-submission');
const title = document.querySelector('#studio-auth-title');

async function finishSubmission() {
  if (!pendingListing) {
    dialog.close();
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
  } catch {
    feedback.textContent = 'Your email is verified, but we couldn’t submit the listing. Your draft is saved. Please try again.';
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
  });

  email.addEventListener('input', () => {
    requestedEmail = undefined;
    code.value = '';
    code.disabled = true;
    step.hidden = true;
    send.textContent = 'Send code';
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
    const button = step.querySelector('button');
    button.disabled = true;
    try {
      const {error} = await client.auth.verifyOtp({email: requestedEmail, token: code.value, type:'email'});
      if (error) throw error;
      code.value = '';
      if (dialog.open) finishSubmission();
    } catch (error) {
      feedback.textContent = error.message || 'Unable to verify the code. Try again.';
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
