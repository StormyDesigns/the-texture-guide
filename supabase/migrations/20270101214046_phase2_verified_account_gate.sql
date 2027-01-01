-- Isolated development only. Restrictive account gate ANDs with existing owner/role policies.
-- The narrow private helper returns one boolean about the authenticated caller; no user
-- lookup parameters, no ability to read auth.users or administer other identities.
create function tg_private.is_verified_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
    and exists (
      select 1 from auth.users u
      where u.id = auth.uid()
        and u.email is not null
        and u.email_confirmed_at is not null
        and coalesce(u.is_anonymous,false) = false
        and u.deleted_at is null
        and (u.banned_until is null or u.banned_until <= now())
    );
$$;
revoke all on function tg_private.is_verified_account() from public, anon, authenticated;
grant execute on function tg_private.is_verified_account() to authenticated;
-- No schema usage for authenticated/anon, no public RPC or exposed auth.users data.
-- Policy references the helper by its resolved function OID.
do $$
declare n text;
begin
 foreach n in array array[
   'user_profiles','user_roles','stylist_listings','listing_revisions',
   'stylist_approvals','listing_approval_events','saved_stylists',
   'hair_profile_sections','hair_section_shares','hair_photos',
   'hair_photo_shares','notification_preferences'
 ] loop
  execute format(
    'create policy verified_account_required on public.%I as restrictive for all to authenticated using ((select tg_private.is_verified_account())) with check ((select tg_private.is_verified_account()))', n
  );
 end loop;
end $$;
-- Scope restriction only to private application buckets; public directory still public.
create policy tg_private_storage_verified_account on storage.objects
as restrictive for all to authenticated
using (bucket_id not in ('tg-hair-private','tg-portfolio-drafts') or (select tg_private.is_verified_account()))
with check (bucket_id not in ('tg-hair-private','tg-portfolio-drafts') or (select tg_private.is_verified_account()));
