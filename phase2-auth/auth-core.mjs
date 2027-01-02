// Shared account controller. Supabase is the authorization authority; browser UI isn't.
export const EXPECTED_URL = 'https://ntpbhvgldbigctrwwlhh.supabase.co';
export function assertDevConfig(config, origin) {
  if (config.url !== EXPECTED_URL || !config.publishableKey.startsWith('sb_publishable_') ||
      !config.allowedOrigins.includes(origin)) throw Error('This preview only runs on an approved development origin.');
}
export function normalizeEmail(value) { return String(value).trim().toLowerCase(); }
export function validEmail(value) { return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
export function validOtp(value, length) { return typeof value === 'string' && value.length === length && /^\d+$/.test(value); }
export function friendlyError(error, operation) {
  const code = error?.code;
  if (error?.status === 429 || ['over_email_send_rate_limit','over_request_rate_limit'].includes(code)) return 'Too many requests. Please wait and try again later.';
  if (['otp_expired','invalid_otp','invalid_grant'].includes(code)) return 'That code is invalid or expired. Check it or request a new one.';
  if (code === 'provider_disabled') return 'Google sign-in is not available yet. Try email.';
  if (operation === 'send') return 'We could not send a code right now. Check your email address and try again later.';
  if (operation === 'verify') return 'We could not verify that code. Check it or request a new one.';
  if (operation === 'google') return 'Google sign-in could not be completed. Try again or use email.';
  return 'We could not complete that action. Please try again.';
}
function checked(result) { if (result.error) throw result.error; return result.data; }
export function createAccountController(client, config) {
  async function verifiedUser() {
    const {user} = checked(await client.auth.getUser());
    if (!user || user.is_anonymous || !user.email_confirmed_at || !user.email) throw Error('Verified email required.');
    return user;
  }
  async function account() {
    const user = await verifiedUser();
    const [profileResult, roleResult] = await Promise.all([
      client.from('user_profiles').select('user_id,first_name,last_name').eq('user_id', user.id).maybeSingle(),
      client.from('user_roles').select('role').eq('user_id', user.id)
    ]);
    return { user, profile: checked(profileResult), roles: checked(roleResult).map(row=>row.role) };
  }
  return {
    async sendCode(rawEmail) {
      if (!config.emailEnabled) throw Error('Email setup is not enabled.');
      const email = normalizeEmail(rawEmail);
      if (!validEmail(email)) throw Error('Invalid email.');
      checked(await client.auth.signInWithOtp({ email, options: { shouldCreateUser:true } }));
      return email;
    },
    async verifyCode(rawEmail, token) {
      if (!config.emailEnabled) throw Error('Email setup is not enabled.');
      const email = normalizeEmail(rawEmail);
      if (!validEmail(email) || !validOtp(token, config.otpLength)) throw Error('Invalid code.');
      checked(await client.auth.verifyOtp({ email, token, type:'email' }));
      return account();
    },
    async startGoogle(redirectTo) {
      if (!config.googleEnabled) throw Error('Google setup is not enabled.');
      const url = new URL(redirectTo);
      if (!config.allowedOrigins.includes(url.origin) || url.pathname !== '/phase2-auth/' || url.search || url.hash) throw Error('Unapproved redirect.');
      checked(await client.auth.signInWithOAuth({ provider:'google', options:{redirectTo} }));
    },
    account,
    async completeProfile(firstName, lastName, marketing) {
      const user = await verifiedUser();
      const first = String(firstName).trim(), last = String(lastName).trim();
      if (!first || !last || first.length > 80 || last.length > 80) throw Error('Enter your first and last name.');
      // Each operation is retryable. Do not overwrite existing consent or assign admin.
      // Insert if absent, then update only editable columns. A merge upsert also
    // attempts to update user_id, which is intentionally immutable.
    checked(await client.from('user_profiles').upsert({user_id:user.id, first_name:first, last_name:last},{onConflict:'user_id',ignoreDuplicates:true}));
    checked(await client.from('user_profiles').update({first_name:first,last_name:last}).eq('user_id',user.id));
      checked(await client.from('user_roles').upsert({user_id:user.id,role:'client'},{onConflict:'user_id,role',ignoreDuplicates:true}));
      checked(await client.from('notification_preferences').upsert({user_id:user.id,marketing_email:marketing===true},{onConflict:'user_id',ignoreDuplicates:true}));
      return account();
    },
    async activateClient() {
      const user = await verifiedUser();
      checked(await client.from('user_roles').upsert({user_id:user.id,role:'client'},{onConflict:'user_id,role',ignoreDuplicates:true}));
      checked(await client.from('notification_preferences').upsert({user_id:user.id},{onConflict:'user_id',ignoreDuplicates:true}));
      return account();
    },
    async signOut(scope='local') {
      if (!['local','global'].includes(scope)) throw Error('Bad scope.');
      checked(await client.auth.signOut({scope}));
    }
  };
}
