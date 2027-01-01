# Phase 2 technical foundation — December 31, 2026 (Pacific)

Development only. Project `ntpbhvgldbigctrwwlhh`, branch `phase-2-development`. Never execute these first-generation migrations directly on the legacy production schema. There is not yet a production migration or application integration.

## Applied and verified
- `20270101022518_phase2_identity_privacy_foundation.sql`: 13 public application tables and one private notification outbox; explicit grants and RLS on every application table; owner, client, stylist and platform-admin boundaries.
- `20270101022658_phase2_foundation_indexes.sql`: policy and foreign-key performance corrections.
- Three storage buckets: private hair/intake photos, private portfolio drafts, public approved portfolio. JPEG, PNG and WebP; 10 MiB per file. These are initial engineering defaults, subject to product validation.
- `tests/phase2_permission_checks.sql`: executed against the isolated dev database; every SQL assertion passed. Five synthetic users within one transaction; rollback verified by zero leftover auth users, profiles, roles, listings or notifications.
- Dev advisor result: no security or performance warnings/errors; one intentional INFO for the deny-all private outbox and seven unused-index INFO findings on empty tables. Monitor after realistic test data.
- No production writes, email delivery, secrets copied, cron jobs configured or media uploaded.

## Boundaries and unfinished work
| Audit item | Progress | Next acceptance gate |
|---|---|---|
| Identity and privileges | Database roles client, stylist, platform_admin; client+stylist may coexist. Admin grant server-only. | Implement actual OTP/Google sessions, account linking, role selection; verify anon, expired token, suspended/deleted account and direct Data API authorization. No Apple or password UI. |
| Approval and edits | Independent approval, draft, immutable revision and published projection. Approved edit does not reset approval; suspension hides public projection. | Build authenticated server-side submit/approve/publish/restore operations; atomic revision events, moderation, concurrency prevention, typed service/photo projection, deletion and explicit publish confirmation. Test first-time and returning stylists. |
| Private hair/profile | Owner-only live profile, explicit snapshots and revocable sharing to approved stylist, saved stylists and preferences. | Implement consent UI, progressive profile autosave/Save & Exit, schema/form validation and data deletion; consultation-specific access is separate and not implemented yet. |
| Storage | Buckets and ownership/share RLS in place. | Test actual upload/download, MIME/content validation, metadata cleanup, deleted users, signed URL expiry and revocation. Old signed URLs may remain usable until expiry; use authenticated downloads or short TTL. Public images are public, never put private images in that bucket. |
| Email / SMS | Dev outbox isolated, unique event key, SMS opt-in cannot be changed by ordinary users. | Configure test-only delivery, isolated provider credentials or local inbox, no real recipient delivery by default, retries/idempotency, token rejection, rate limiting. Do not enable paid SMS or new paid infrastructure without approval. |
| Waitlist | Legacy production remains untouched. | Synthetic development implementation/abuse testing with rate limits and replay; preserve welcome confirmation, existing unsubscribes and deduplication. |
| Legacy reviewers / migrations | Dev avoids broad public SECURITY DEFINER endpoints. | Inspect legacy consumers, preserve stable IDs/slugs/approved snapshots, translate to new model, restore/rollback rehearsal with synthetic fixtures, verify reviewer and worker path. Extension and grant cleanup after dependency verification only. |
| Performance | Lean approved listing projection, indexed owner and active share queries. | Build service/portfolio normalization including cover ordering and alt text; pagination, query budgets, storage transforms and representative load testing. |

## Release gate
Before collecting sensitive client data, run real API/browser authorization and storage acceptance tests using independently authenticated synthetic accounts. Configure the dev-only Auth provider settings, redirect allowlist, SMTP/OTP limits/templates and Google credentials; no live settings or live email secrets. Keep service-role keys exclusively server-side. Never publish a preview pointed at the live Supabase API. Before migrating production, produce reversible migration scripts and a verified backup/restore and compatibility plan. A passing SQL test suite is not a penetration test or launch approval.

## Repeatable verification
Run the two migrations in a fresh isolated Supabase environment in order; then run the permission test using a privileged SQL connection on that isolated environment. It intentionally impersonates Postgres roles and JWT claims and rolls back, rather than generating actual login tokens. Re-run Supabase security and performance advisors. Migration filenames match the hosted dev project migration history.
