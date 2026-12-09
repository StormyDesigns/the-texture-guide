const form = document.querySelector('#launch-form');
const status = document.querySelector('#launch-status');
const button = form.querySelector('button');
const key = 'sb_publishable_6CJ8o-1laBy1h-c1TuhaFA_1fKBLIqo';

form.addEventListener('submit', async event => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Joining the launch list…';
  try {
    const response = await fetch('https://vtjhmxihlzvyetrfngpq.supabase.co/rest/v1/rpc/join_texture_guide_waitlist', {
      method: 'POST',
      headers: {apikey:key, 'Content-Type':'application/json'},
      body: JSON.stringify({subscriber_email:document.querySelector('#launch-email').value.trim()})
    });
    if (!response.ok) throw new Error('Waitlist unavailable');
    status.textContent = 'You’re on the list! We’ll let you know as soon as The Texture Guide launches.';
    form.reset();
  } catch {
    status.textContent = 'We couldn’t save your email. Please try again later.';
  } finally {
    button.disabled = false;
  }
});
