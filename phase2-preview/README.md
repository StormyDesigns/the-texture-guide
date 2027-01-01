# Phase 2A — client authentication development

## Environment
- Production: GitHub Pages publishes main; the existing Supabase project is production. Do not modify or use it for test signups.
- Development: phase-2-development code branch. Free isolated Supabase project `Texture Guide Development` is provisioned and healthy (ref `ntpbhvgldbigctrwwlhh`, URL `https://ntpbhvgldbigctrwwlhh.supabase.co`). Connectivity SQL returned 1 and public schema is empty. The unrelated demo project was paused with owner approval. No production data, secrets, jobs or email functions have been copied.
- phase2-preview/index.html is a fictional UI prototype, not a real auth implementation. It makes no network requests, sends no email, and stores no account details. Open it locally from the branch. Never deploy its demo code as real authentication.

## Confirmed requirements
- Combined registration/login via email OTP and Google Sign-In; Apple deferred. Verify provider identities before linking accounts. Existing stylist and admin permissions must be preserved; roles must not be taken from editable user metadata.
- Verified email, first and last name; optional marketing consent. Phone optional at signup; required for native appointment booking (including phone consultation). SMS reminders opt-in separately from marketing and email confirmations.
- Hair profile optional; general history separate from service intake. Photo data private. Hair profiles and phone preferences can be edited later.
- Preserve intended action after login (save, consultation, native booking); resume only after checking service/listing availability. No account required to browse or follow ordinary external booking links.
- Existing booking platforms remain supported. Consultations support intake forms, pre-booking review, at-appointment consultation, and standalone free/paid appointments. No client-visible AI estimates or dedicated status tracker.

## Production audit (read-only)
- Static HTML/CSS/JS, GitHub Pages root of main; no package.json located at root.
- Existing stylist UI uses 8-digit OTP, not six.
- Public schema inspection returned launch_waitlist and stylist_submissions; both have RLS enabled. stylist_submissions links stylist_id to auth.users; no client account table found.
- Verify all migrations, grants, actual policies, server functions, auth provider settings and storage buckets before implementing. Eleven migration records and two live email functions found. Policy catalog response was inconclusive; inspect grants, policies, RPCs and functions before reproducing minimum schema, not any live hooks. Development branch was two commits ahead and one behind main before this update; reconcile main into development before real implementation. No production data or secrets copied.

## Implementation gate
1. Isolated backend provisioned. Next: schema-only baseline, synthetic fixtures, separate credentials and redirect allowlist; no real Resend/Stripe data or live SMS during tests. Keep all preview UI requests off production; no API service-role key in browser or repo.
2. Configure email template and OTP provider; verify current official Supabase docs, then configure Google OAuth (Apple deferred). Use a dedicated development callback URL and safe, same-origin return intents.
3. Define client-owned profile and preference rows keyed by auth user ID, role checks based on trusted authorization data, and row-level policies. Do not make existing stylist records public or allow self-assigned admin access.
4. Implement actual auth and role-preserving account management, secure phone verification and account recovery. Plan deletion with appointment/payment obligations and session revocation.
5. Test wrong/expired codes, resend limits, provider cancellation/failure, missing names, interrupted registration, duplicates, existing stylist access, logout/session expiry, account changes, and unauthorized reads/writes.
6. Test mobile and desktop; confirm no cross-environment traffic or regressions. Review before any merge into main.
7. Phase 3: integrate native booking, payments, standalone consultations, SMS reminders and payment credits. Use external communication services rather than building calling systems.

Prototype status: simulated email and Google journeys; incorrect/expired OTP, basic cooldown, failed provider, existing stylist role scenario, optional onboarding, intent continuation. No production authentication, external integration, actual route continuation, persistent profiles, phone verification or deletion flow implemented.
