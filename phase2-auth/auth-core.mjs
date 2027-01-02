// Shared account controller. Supabase is the authorization authority; browser UI isn't.
export const EXPECTED_URL = 'https://ntpbhvgldbigctrwwlhh.supabase.co';
export function assertDevConfig(config, origin) {
  if (config.url !== EXPECTED_URL || !config.publishableKey.startsWith('sb_publishable_') ||
      !config.allowedOrigins.includes(origin)) throw Error('This preview only runs on an approved development origin.');
}
export function normalizeEmail(value) { return String(value).trim().toLowerCase(); }
export function validEmail(value) { return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
export function validOtp(value, length) { return typeof value === 'string' && value.length === length && /^\d+$/.test(value); }
// Translate structured error codes and the failed operation; never surface raw backend text.
export function friendlyError(error, operation) {
  const stage = error?.stage || operation, code = error?.code, status = Number(error?.status);
  const support = ' If this keeps happening, contact support.';
  if (stage === 'account_after_verify') return 'Your code was accepted, but we couldn’t open your account. Select Try again, or sign out and sign back in.' + support;
  if ([ 'session_not_found', 'session_expired', 'refresh_token_not_found', 'refresh_token_already_used', 'bad_jwt' ].includes(code) || status === 401) return 'Your sign-in session is no longer valid. Sign out and sign in again to continue.';
  if (status === 429 || ['over_email_send_rate_limit','over_request_rate_limit','over_sms_send_rate_limit'].includes(code)) return 'Too many requests. Wait a few minutes, then try again.';
  if (stage === 'verify' && ['otp_expired','invalid_otp','invalid_grant','validation_failed'].includes(code)) return 'The verification code you entered is incorrect or has expired. Double-check the six-digit code we sent to your email, or select Resend code to receive a new one.';
  if (code === 'provider_disabled' || code === 'email_provider_disabled') return stage === 'google' ? 'Google sign-in is not available yet. Continue with email instead.' : 'Email sign-in is temporarily unavailable. Contact support to continue.';
  if (stage === 'google' && ['access_denied','user_cancelled'].includes(code)) return 'Google sign-in was canceled. Try Google again or continue with email.';
  if (stage === 'send' && ['email_address_invalid','validation_failed'].includes(code)) return 'Check that your email address is spelled correctly, then try again.';
  const network = error?.name === 'TypeError' || error?.name === 'AuthRetryableFetchError' || status === 0 || code === 'NETWORK_ERROR';
  const temporary = status >= 500 || code === 'unexpected_failure';
  if (network || temporary) {
    const next = network ? ' Check your connection and try again.' : ' The service may be temporarily unavailable. Try again in a few minutes.';
    if (['profile','profile_insert','profile_update','client_role','preferences'].includes(stage)) return 'We couldn’t finish saving your account details.' + next + ' You don’t need to re-enter your name.';
    if (stage === 'send') return 'We couldn’t send your verification code.' + next;
    if (stage === 'verify') return 'We couldn’t confirm your code.' + next + ' If the code is no longer valid, request a new one.';
    return 'We couldn’t connect to your account.' + next;
  }
  if (code === 'invalid_name') return 'Enter a first and last name, each 80 characters or fewer.';
  if (['profile_insert','profile_update','profile'].includes(stage)) return 'Your email is verified, but we couldn’t finish saving your name. Your entries are still here. Select Continue to retry.' + support;
  if (stage === 'client_role') return 'Your name is saved, but we couldn’t finish setting up your client account. Select Continue to retry.' + support;
  if (stage === 'preferences') return 'Your name is saved, but we couldn’t save your notification preferences. Select Continue to retry.' + support;
  if (stage === 'session') return 'We couldn’t check your sign-in session. Select Try again, or sign out and sign in again.' + support;
  if (stage === 'account_load') return 'We couldn’t load your account details. Select Try again or sign out and sign back in.' + support;
  if (stage === 'send') return 'We couldn’t send your verification code. Check your email address and try again.' + support;
  if (stage === 'verify') return 'We couldn’t verify your code. Double-check the six-digit code we sent to your email, or select Resend code to receive a new one.' + support;
  if (stage === 'google') return 'Google sign-in couldn’t be completed. Try Google again or continue with email.' + support;
  if (stage === 'signout') return 'We couldn’t sign you out. Try signing out again before leaving this device.' + support;
  return 'Something interrupted this step. Try again.' + support;
}
function stageError(error, stage) {
  return {stage, code:error?.code, status:error?.status, name:error?.name};
}
async function checked(stage, call) {
  try {
    const result = await call();
    if (result.error) throw result.error;
    return result.data;
  } catch (error) { throw stageError(error,stage); }
}
export function createAccountController(client, config) {
  async function verifiedUser() {
    const {user} = await checked('session',()=>client.auth.getUser());
    if (!user || user.is_anonymous || !user.email_confirmed_at || !user.email) throw stageError({code:'session_not_found'},'session');
    return user;
  }
  async function account() {
    const user = await verifiedUser();
    const [profile, roles, preferences] = await Promise.all([
      checked('account_load',()=>client.from('user_profiles').select('user_id,first_name,last_name').eq('user_id', user.id).maybeSingle()),
      checked('account_load',()=>client.from('user_roles').select('role').eq('user_id', user.id)),
      checked('account_load',()=>client.from('notification_preferences').select('user_id').eq('user_id', user.id).maybeSingle())
    ]);
    return { user, profile, roles: roles.map(row=>row.role), preferencesReady: !!preferences };
  }
  return {
    async sendCode(rawEmail) {
      if (!config.emailEnabled) throw Error('Email setup is not enabled.');
      const email = normalizeEmail(rawEmail);
      if (!validEmail(email)) throw Error('Invalid email.');
      await checked('send',()=>client.auth.signInWithOtp({ email, options: { shouldCreateUser:true } }));
      return email;
    },
    async verifyCode(rawEmail, token) {
      if (!config.emailEnabled) throw Error('Email setup is not enabled.');
      const email = normalizeEmail(rawEmail);
      if (!validEmail(email) || !validOtp(token, config.otpLength)) throw Error('Invalid code.');
      await checked('verify',()=>client.auth.verifyOtp({ email, token, type:'email' }));
      try { return await account(); } catch (error) { throw stageError(error,'account_after_verify'); }
    },
    async startGoogle(redirectTo) {
      if (!config.googleEnabled) throw Error('Google setup is not enabled.');
      // Compare the literal callback to the allowlist, not only its parsed origin.
      if (typeof redirectTo !== 'string' || !config.allowedOrigins.some(origin => redirectTo === origin + '/phase2-auth/')) throw Error('Unapproved redirect.');
      await checked('google',()=>client.auth.signInWithOAuth({ provider:'google', options:{redirectTo} }));
    },
    account,
    async completeProfile(firstName, lastName, marketing) {
      const user = await verifiedUser();
      const first = String(firstName).trim(), last = String(lastName).trim();
      if (!first || !last || first.length > 80 || last.length > 80) throw stageError({code:'invalid_name'},'profile');
      // Each operation is retryable. Do not overwrite existing consent or assign admin.
      // Insert if absent, then update only editable columns. A merge upsert also
    // attempts to update user_id, which is intentionally immutable.
      await checked('profile_insert',()=>client.from('user_profiles').upsert({user_id:user.id, first_name:first, last_name:last},{onConflict:'user_id',ignoreDuplicates:true}));
      await checked('profile_update',()=>client.from('user_profiles').update({first_name:first,last_name:last}).eq('user_id',user.id));
      await checked('client_role',()=>client.from('user_roles').upsert({user_id:user.id,role:'client'},{onConflict:'user_id,role',ignoreDuplicates:true}));
      await checked('preferences',()=>client.from('notification_preferences').upsert({user_id:user.id,marketing_email:marketing===true},{onConflict:'user_id',ignoreDuplicates:true}));
      return account();
    },
    async activateClient() {
      const user = await verifiedUser();
      await checked('client_role',()=>client.from('user_roles').upsert({user_id:user.id,role:'client'},{onConflict:'user_id,role',ignoreDuplicates:true}));
      await checked('preferences',()=>client.from('notification_preferences').upsert({user_id:user.id},{onConflict:'user_id',ignoreDuplicates:true}));
      return account();
    },
    async signOut(scope='local') {
      if (!['local','global'].includes(scope)) throw Error('Bad scope.');
      await checked('signout',()=>client.auth.signOut({scope}));
    }
  };
}
