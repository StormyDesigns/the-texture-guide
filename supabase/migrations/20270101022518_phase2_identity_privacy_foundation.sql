-- Texture Guide Development only. Never run directly on the existing production database.
-- Additive first migration for account / privacy foundation; no legacy migration or delivery jobs.
create schema tg_private;
revoke all on schema tg_private from public, anon, authenticated;
grant usage on schema tg_private to service_role;

create table public.user_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 first_name text check (char_length(first_name)<=100),
 last_name text check (char_length(last_name)<=100),
 created_at timestamptz not null default now()
);
create table public.user_roles (
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('client','stylist','platform_admin')),
 granted_at timestamptz not null default now(),
 primary key(user_id,role)
);
create table public.stylist_listings (
 stylist_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 draft jsonb not null default '{}'::jsonb check (jsonb_typeof(draft)='object' and octet_length(draft::text)<=200000)
);
create table public.listing_revisions (
 id uuid primary key default gen_random_uuid(),
 stylist_id uuid not null references public.stylist_listings(stylist_id) on delete cascade,
 content jsonb not null check (jsonb_typeof(content)='object' and octet_length(content::text)<=200000),
 created_at timestamptz not null default now(),
 unique (stylist_id,id)
);
create index listing_revisions_owner_created_idx on public.listing_revisions(stylist_id,created_at desc);
-- Only trusted backend may decide initial approval or suspension.
create table public.stylist_approvals (
 stylist_id uuid primary key references public.stylist_listings(stylist_id) on delete cascade,
 status text not null check (status in ('pending','approved','declined','suspended')),
 decided_at timestamptz,
 reviewed_revision_id uuid,
 foreign key (stylist_id,reviewed_revision_id) references public.listing_revisions(stylist_id,id)
);
create table public.listing_approval_events (
 id uuid primary key default gen_random_uuid(),
 stylist_id uuid not null references public.stylist_listings(stylist_id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 status text not null check (status in ('pending','approved','declined','suspended')),
 revision_id uuid,
 created_at timestamptz not null default now(),
 foreign key (stylist_id,revision_id) references public.listing_revisions(stylist_id,id)
);
create index approval_events_owner_idx on public.listing_approval_events(stylist_id,created_at desc);
-- Explicit public projection, no private contact data, raw listing JSON or client data.
-- Backend must atomically validate approval, revision ownership, moderation, and published media.
create table public.published_listings (
 stylist_id uuid primary key references public.stylist_listings(stylist_id) on delete cascade,
 revision_id uuid not null,
 slug text unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,119}$'),
 display_name text not null check (char_length(display_name) between 1 and 160),
 area text not null check (char_length(area) between 1 and 120),
 bio text check (char_length(bio)<=4000),
 is_active boolean not null default false,
 published_at timestamptz not null default now(),
 foreign key(stylist_id,revision_id) references public.listing_revisions(stylist_id,id)
);
create index published_listings_active_idx on public.published_listings(area,display_name) where is_active;
create table public.saved_stylists (
 user_id uuid not null references auth.users(id) on delete cascade,
 stylist_id uuid not null references public.stylist_listings(stylist_id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,stylist_id)
);
create index saved_stylists_stylist_idx on public.saved_stylists(stylist_id);
create table public.hair_profile_sections (
 user_id uuid not null references auth.users(id) on delete cascade,
 section text not null check(section in ('characteristics','history','condition','routine','goals','other')),
 answers jsonb not null default '{}'::jsonb check(jsonb_typeof(answers)='object' and octet_length(answers::text)<=64000),
 updated_at timestamptz not null default now(),
 primary key(user_id,section)
);
-- Share only explicit snapshots, never the live profile. Revocation is one-way via column grant.
create table public.hair_section_shares (
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references auth.users(id) on delete cascade,
 stylist_id uuid not null references public.stylist_listings(stylist_id) on delete cascade,
 section text not null check(section in ('characteristics','history','condition','routine','goals','other')),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=64000),
 purpose text not null check(char_length(purpose) between 1 and 300),
 created_at timestamptz not null default now(),
 revoked_at timestamptz
);
create index hair_section_shares_client_idx on public.hair_section_shares(client_id,created_at desc);
create index hair_section_shares_stylist_active_idx on public.hair_section_shares(stylist_id) where revoked_at is null;
create table public.hair_photos (
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references auth.users(id) on delete cascade,
 object_path text not null unique check (char_length(object_path)<=512 and split_part(object_path,'/',1)=client_id::text and split_part(object_path,'/',2)<>''),
 created_at timestamptz not null default now(),
 unique(id,client_id)
);
create index hair_photos_client_idx on public.hair_photos(client_id);
create table public.hair_photo_shares (
 id uuid primary key default gen_random_uuid(),
 photo_id uuid not null,
 client_id uuid not null references auth.users(id) on delete cascade,
 stylist_id uuid not null references public.stylist_listings(stylist_id) on delete cascade,
 purpose text not null check(char_length(purpose) between 1 and 300),
 created_at timestamptz not null default now(),
 revoked_at timestamptz,
 foreign key(photo_id,client_id) references public.hair_photos(id,client_id) on delete cascade
);
create index hair_photo_shares_stylist_active_idx on public.hair_photo_shares(stylist_id,photo_id) where revoked_at is null;
create index hair_photo_shares_client_idx on public.hair_photo_shares(client_id,photo_id);
create index hair_photo_shares_photo_fk_idx on public.hair_photo_shares(photo_id,client_id);
create table public.notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 appointment_email boolean not null default true,
 marketing_email boolean not null default false,
 marketing_sms boolean not null default false,
 appointment_sms boolean not null default false
);
-- No delivery worker, notification cron, production keys, or real delivery.
create table tg_private.notification_outbox (
 id uuid primary key default gen_random_uuid(),
 recipient_user_id uuid not null references auth.users(id) on delete cascade,
 event_key text not null unique,
 payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index notification_outbox_recipient_idx on tg_private.notification_outbox(recipient_user_id);
alter table tg_private.notification_outbox enable row level security;
revoke all on tg_private.notification_outbox from public,anon,authenticated;
grant select,insert,update,delete on tg_private.notification_outbox to service_role;

-- Reset potentially inherited table grants. Explicit column-level permissions below.
do $$
declare n text;
begin
 foreach n in array array['user_profiles','user_roles','stylist_listings','listing_revisions','stylist_approvals','listing_approval_events','published_listings','saved_stylists','hair_profile_sections','hair_section_shares','hair_photos','hair_photo_shares','notification_preferences'] loop
  execute format('alter table public.%I enable row level security',n);
  execute format('revoke all on public.%I from public, anon, authenticated',n);
  execute format('grant select, insert, update, delete on public.%I to service_role',n);
 end loop;
end $$;
-- Immutable history for ordinary users; insert columns omit IDs/timestamps.
-- History may be read/inserted by trusted backend; not mutated in place.
revoke update,delete on public.listing_revisions,public.listing_approval_events from service_role;

-- Database guard: no active projection without initial approval, and suspension/decline
-- atomically hides any published projection. Trigger functions are invoker, private.
create function tg_private.guard_publication() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.is_active and not exists (select 1 from public.stylist_approvals a where a.stylist_id=new.stylist_id and a.status='approved') then
   raise exception 'Approved stylist required for publication' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function tg_private.guard_publication() from public,anon,authenticated;
grant execute on function tg_private.guard_publication() to service_role;
create trigger tg_guard_publication before insert or update on public.published_listings
 for each row execute function tg_private.guard_publication();
create function tg_private.hide_unapproved_publication() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
   update public.published_listings set is_active=false where stylist_id=old.stylist_id;
   return old;
 end if;
 if new.status<>'approved' then
   update public.published_listings set is_active=false where stylist_id=new.stylist_id;
 end if;
 return new;
end $$;
revoke all on function tg_private.hide_unapproved_publication() from public,anon,authenticated;
grant execute on function tg_private.hide_unapproved_publication() to service_role;
create trigger tg_hide_unapproved after update of status or delete on public.stylist_approvals
 for each row execute function tg_private.hide_unapproved_publication();

grant select on public.user_profiles to authenticated;
grant insert(user_id,first_name,last_name),update(first_name,last_name) on public.user_profiles to authenticated;
grant select on public.user_roles to authenticated;
grant insert(user_id,role) on public.user_roles to authenticated;
grant select on public.stylist_listings to authenticated;
grant insert(stylist_id,draft),update(draft) on public.stylist_listings to authenticated;
grant select on public.listing_revisions to authenticated;
grant insert(stylist_id,content) on public.listing_revisions to authenticated;
grant select on public.stylist_approvals,public.listing_approval_events to authenticated;
grant select on public.published_listings to anon,authenticated;
grant select,delete on public.saved_stylists to authenticated;
grant insert(user_id,stylist_id) on public.saved_stylists to authenticated;
grant select,delete on public.hair_profile_sections to authenticated;
grant insert(user_id,section,answers),update(answers,updated_at) on public.hair_profile_sections to authenticated;
grant select on public.hair_section_shares to authenticated;
grant insert(client_id,stylist_id,section,snapshot,purpose),update(revoked_at) on public.hair_section_shares to authenticated;
grant select,delete on public.hair_photos to authenticated;
grant insert(client_id,object_path) on public.hair_photos to authenticated;
grant select on public.hair_photo_shares to authenticated;
grant insert(photo_id,client_id,stylist_id,purpose),update(revoked_at) on public.hair_photo_shares to authenticated;
grant select on public.notification_preferences to authenticated;
-- SMS opt-in cannot be set by a browser until verified phone/consent backend exists.
grant insert(user_id,appointment_email,marketing_email),update(appointment_email,marketing_email) on public.notification_preferences to authenticated;
create policy profiles_own_select on public.user_profiles for select to authenticated using(user_id=(select auth.uid()));
create policy profiles_own_insert on public.user_profiles for insert to authenticated with check(user_id=(select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true');
create policy profiles_own_update on public.user_profiles for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy roles_own_read on public.user_roles for select to authenticated using(user_id=(select auth.uid()));
create policy roles_self_activate on public.user_roles for insert to authenticated with check(user_id=(select auth.uid()) and role in ('client','stylist') and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true');

create policy listings_owner_reviewer_read on public.stylist_listings for select to authenticated using(stylist_id=(select auth.uid()) or exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='platform_admin'));
create policy listings_owner_insert on public.stylist_listings for insert to authenticated with check(stylist_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='stylist'));
create policy listings_owner_update on public.stylist_listings for update to authenticated using(stylist_id=(select auth.uid())) with check(stylist_id=(select auth.uid()));
create policy revisions_owner_reviewer_read on public.listing_revisions for select to authenticated using(stylist_id=(select auth.uid()) or exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='platform_admin'));
create policy revision_append_owner on public.listing_revisions for insert to authenticated with check(stylist_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='stylist'));
create policy approvals_owner_reviewer_read on public.stylist_approvals for select to authenticated using(stylist_id=(select auth.uid()) or exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='platform_admin'));
create policy approval_events_owner_reviewer_read on public.listing_approval_events for select to authenticated using(stylist_id=(select auth.uid()) or exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='platform_admin'));
create policy approved_projection_read on public.published_listings for select to anon,authenticated using(is_active);
create policy saves_owner_read on public.saved_stylists for select to authenticated using(user_id=(select auth.uid()));
create policy saves_owner_insert on public.saved_stylists for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='client') and exists(select 1 from public.published_listings p where p.stylist_id=saved_stylists.stylist_id and p.is_active));
create policy saves_owner_delete on public.saved_stylists for delete to authenticated using(user_id=(select auth.uid()));
create policy hair_owner_read on public.hair_profile_sections for select to authenticated using(user_id=(select auth.uid()));
create policy hair_owner_insert on public.hair_profile_sections for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='client'));
create policy hair_owner_update on public.hair_profile_sections for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy hair_owner_delete on public.hair_profile_sections for delete to authenticated using(user_id=(select auth.uid()));

create policy section_share_read on public.hair_section_shares for select to authenticated using(client_id=(select auth.uid()) or (stylist_id=(select auth.uid()) and revoked_at is null and exists(select 1 from public.stylist_approvals a where a.stylist_id=(select auth.uid()) and a.status='approved')));
create policy section_share_create on public.hair_section_shares for insert to authenticated with check(client_id=(select auth.uid()) and revoked_at is null and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='client') and exists(select 1 from public.published_listings p where p.stylist_id=hair_section_shares.stylist_id and p.is_active));
create policy section_share_revoke on public.hair_section_shares for update to authenticated using(client_id=(select auth.uid()) and revoked_at is null) with check(client_id=(select auth.uid()) and revoked_at is not null);

create policy photo_share_read on public.hair_photo_shares for select to authenticated using(client_id=(select auth.uid()) or (stylist_id=(select auth.uid()) and revoked_at is null and exists(select 1 from public.stylist_approvals a where a.stylist_id=(select auth.uid()) and a.status='approved')));
create policy photo_share_create on public.hair_photo_shares for insert to authenticated with check(client_id=(select auth.uid()) and revoked_at is null and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='client') and exists(select 1 from public.published_listings p where p.stylist_id=hair_photo_shares.stylist_id and p.is_active));
create policy photo_share_revoke on public.hair_photo_shares for update to authenticated using(client_id=(select auth.uid()) and revoked_at is null) with check(client_id=(select auth.uid()) and revoked_at is not null);
create policy hair_photo_read on public.hair_photos for select to authenticated using(client_id=(select auth.uid()) or exists(select 1 from public.hair_photo_shares g where g.photo_id=hair_photos.id and g.client_id=hair_photos.client_id and g.stylist_id=(select auth.uid()) and g.revoked_at is null));
create policy hair_photo_create on public.hair_photos for insert to authenticated with check(client_id=(select auth.uid()) and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='client'));
create policy hair_photo_delete on public.hair_photos for delete to authenticated using(client_id=(select auth.uid()));
create policy notification_pref_read on public.notification_preferences for select to authenticated using(user_id=(select auth.uid()));
create policy notification_pref_create on public.notification_preferences for insert to authenticated with check(user_id=(select auth.uid()));
create policy notification_pref_update on public.notification_preferences for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Portfolio drafts private. Approved published media should be promoted by a trusted service later.
-- Client photos remain private, no direct storage access by admin.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('tg-hair-private','tg-hair-private',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('tg-portfolio-drafts','tg-portfolio-drafts',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('tg-portfolio-published','tg-portfolio-published',true,10485760,array['image/jpeg','image/png','image/webp']);
create policy tg_hair_upload_owner on storage.objects for insert to authenticated with check(bucket_id='tg-hair-private' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='client'));
create policy tg_hair_read_owner_or_shared on storage.objects for select to authenticated using(bucket_id='tg-hair-private' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.hair_photos hp join public.hair_photo_shares g on g.photo_id=hp.id and g.client_id=hp.client_id where hp.object_path=storage.objects.name and g.stylist_id=(select auth.uid()) and g.revoked_at is null)));
create policy tg_hair_delete_owner on storage.objects for delete to authenticated using(bucket_id='tg-hair-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy tg_portfolio_draft_upload on storage.objects for insert to authenticated with check(bucket_id='tg-portfolio-drafts' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.user_roles where user_id=(select auth.uid()) and role='stylist'));
create policy tg_portfolio_draft_read on storage.objects for select to authenticated using(bucket_id='tg-portfolio-drafts' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy tg_portfolio_draft_delete on storage.objects for delete to authenticated using(bucket_id='tg-portfolio-drafts' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- No update/upsert policy: changing a shared path in place could silently replace consented media.
-- No ordinary write to published bucket. No real media attached in this migration.
