-- Run only in the isolated development database. Synthetic identities, no email delivery, rollback.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at,created_at,updated_at) values
 ('a1000000-0000-4000-8000-000000000001','tg-client-a@example.invalid','authenticated','authenticated',now(),now(),now()),
 ('a1000000-0000-4000-8000-000000000002','tg-client-b@example.invalid','authenticated','authenticated',now(),now(),now()),
 ('a1000000-0000-4000-8000-000000000003','tg-stylist-a@example.invalid','authenticated','authenticated',now(),now(),now()),
 ('a1000000-0000-4000-8000-000000000004','tg-stylist-b@example.invalid','authenticated','authenticated',now(),now(),now()),
 ('a1000000-0000-4000-8000-000000000005','tg-admin@example.invalid','authenticated','authenticated',now(),now(),now());
insert into public.user_roles(user_id,role) values
 ('a1000000-0000-4000-8000-000000000001','client'),
 ('a1000000-0000-4000-8000-000000000002','client'),
 ('a1000000-0000-4000-8000-000000000003','stylist'),
 ('a1000000-0000-4000-8000-000000000004','stylist'),
 ('a1000000-0000-4000-8000-000000000005','platform_admin');
insert into public.stylist_listings(stylist_id,draft) values
 ('a1000000-0000-4000-8000-000000000003','{"name":"Synthetic Stylist A"}'),
 ('a1000000-0000-4000-8000-000000000004','{"name":"Synthetic Stylist B"}');
insert into public.listing_revisions(id,stylist_id,content) values
 ('a2000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000003','{"name":"Synthetic Stylist A"}'),
 ('a2000000-0000-4000-8000-000000000004','a1000000-0000-4000-8000-000000000004','{"name":"Synthetic Stylist B"}');
insert into public.stylist_approvals(stylist_id,status,reviewed_revision_id) values
 ('a1000000-0000-4000-8000-000000000003','approved','a2000000-0000-4000-8000-000000000003'),
 ('a1000000-0000-4000-8000-000000000004','pending','a2000000-0000-4000-8000-000000000004');
insert into public.published_listings(stylist_id,revision_id,slug,display_name,area,is_active) values
 ('a1000000-0000-4000-8000-000000000003','a2000000-0000-4000-8000-000000000003','synthetic-a','Synthetic Stylist A','Test area',true);
do $$ begin
 begin
 insert into public.published_listings(stylist_id,revision_id,slug,display_name,area,is_active) values
 ('a1000000-0000-4000-8000-000000000004','a2000000-0000-4000-8000-000000000004','synthetic-b','Synthetic Stylist B','Test area',true);
 raise exception 'FAIL pending listing published';
 exception when insufficient_privilege then null; end;
end $$;
-- Anonymous only gets approved projection.
set local role anon;
do $$ begin
 if (select count(*) from public.published_listings where slug like 'synthetic-%')<>1 then raise exception 'FAIL anonymous projection'; end if;
 begin perform * from public.hair_profile_sections; raise exception 'FAIL anon read hair'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Client A: can manage own profile, share explicitly, cannot escalate or impersonate.
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 insert into public.user_profiles(user_id,first_name) values(auth.uid(),'Synthetic Client A');
 insert into public.hair_profile_sections(user_id,section,answers) values(auth.uid(),'history','{"test":"private"}');
 insert into public.hair_section_shares(client_id,stylist_id,section,snapshot,purpose)
 values(auth.uid(),'a1000000-0000-4000-8000-000000000003','history','{"test":"shared snapshot"}','synthetic consultation');
 insert into public.hair_photos(client_id,object_path) values(auth.uid(),auth.uid()::text||'/synthetic-photo.jpg');
 insert into public.hair_photo_shares(photo_id,client_id,stylist_id,purpose)
 select id,auth.uid(),'a1000000-0000-4000-8000-000000000003','synthetic photo consent' from public.hair_photos where client_id=auth.uid();
 insert into public.saved_stylists(user_id,stylist_id) values(auth.uid(),'a1000000-0000-4000-8000-000000000003');
 insert into public.notification_preferences(user_id) values(auth.uid());
 begin insert into public.user_roles(user_id,role) values(auth.uid(),'platform_admin');raise exception 'FAIL admin escalation';exception when insufficient_privilege then null;end;
 begin insert into public.user_roles(user_id,role) values('a1000000-0000-4000-8000-000000000002','stylist');raise exception 'FAIL other user role';exception when insufficient_privilege then null;end;
 begin insert into public.stylist_listings(stylist_id) values(auth.uid());raise exception 'FAIL client-only stylist listing';exception when insufficient_privilege then null;end;
 begin update public.notification_preferences set appointment_sms=true where user_id=auth.uid();raise exception 'FAIL SMS preference bypass';exception when insufficient_privilege then null;end;
end $$;
-- Client B: no access to Client A records; cannot share a photo owned by A.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if exists(select 1 from public.hair_profile_sections where user_id='a1000000-0000-4000-8000-000000000001') or exists(select 1 from public.hair_photos where client_id='a1000000-0000-4000-8000-000000000001') or exists(select 1 from public.hair_section_shares where client_id='a1000000-0000-4000-8000-000000000001') or exists(select 1 from public.saved_stylists where user_id='a1000000-0000-4000-8000-000000000001') then raise exception 'FAIL cross client read'; end if;
 insert into public.user_roles(user_id,role) values(auth.uid(),'stylist');
 if (select count(*) from public.user_roles where user_id=auth.uid())<>2 then raise exception 'FAIL dual role';end if;
end $$;
-- Stylist A sees exactly shared snapshot and photo metadata, not live profile.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if (select count(*) from public.hair_section_shares where client_id='a1000000-0000-4000-8000-000000000001')<>1 then raise exception 'FAIL shared snapshot';end if;
 if (select count(*) from public.hair_photos where client_id='a1000000-0000-4000-8000-000000000001')<>1 then raise exception 'FAIL shared photo metadata';end if;
 if exists(select 1 from public.hair_profile_sections where user_id='a1000000-0000-4000-8000-000000000001') then raise exception 'FAIL stylist unshared section';end if;
 if exists(select 1 from public.stylist_listings where stylist_id='a1000000-0000-4000-8000-000000000004') then raise exception 'FAIL other stylist draft';end if;
 update public.stylist_listings set draft='{"name":"Synthetic edited A"}' where stylist_id=auth.uid();
 insert into public.listing_revisions(stylist_id,content) values(auth.uid(),'{"name":"Synthetic edited A"}');
 if (select status from public.stylist_approvals where stylist_id=auth.uid())<>'approved' then raise exception 'FAIL draft edit reset approval';end if;
 if (select display_name from public.published_listings where stylist_id=auth.uid())<>'Synthetic Stylist A' then raise exception 'FAIL draft leaked public';end if;
 begin update public.stylist_approvals set status='approved' where stylist_id=auth.uid();raise exception 'FAIL self approval';exception when insufficient_privilege then null;end;
 begin update public.published_listings set display_name='Unauthorized' where stylist_id=auth.uid();raise exception 'FAIL direct publish';exception when insufficient_privilege then null;end;
 begin update public.listing_revisions set content='{}' where stylist_id=auth.uid();raise exception 'FAIL rewrite revision';exception when insufficient_privilege then null;end;
end $$;
-- Reviewer can inspect stylist drafts but cannot read private client hair.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000005',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000005","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if (select count(*) from public.stylist_listings where stylist_id in ('a1000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000004'))<>2 then raise exception 'FAIL admin listing review';end if;
 if exists(select 1 from public.hair_profile_sections where user_id='a1000000-0000-4000-8000-000000000001') then raise exception 'FAIL admin hair access';end if;
end $$;
-- Client revokes; stylist no longer sees the shared material.
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
update public.hair_section_shares set revoked_at=now() where client_id=auth.uid();
update public.hair_photo_shares set revoked_at=now() where client_id=auth.uid();
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if exists(select 1 from public.hair_section_shares where client_id='a1000000-0000-4000-8000-000000000001') or exists(select 1 from public.hair_photos where client_id='a1000000-0000-4000-8000-000000000001') then raise exception 'FAIL revocation';end if;
end $$;
reset role;
-- Trusted moderation update automatically hides public listing.
update public.stylist_approvals set status='suspended' where stylist_id='a1000000-0000-4000-8000-000000000003';
set local role anon;
do $$ begin
 if exists(select 1 from public.published_listings where slug='synthetic-a') then raise exception 'FAIL suspension visibility';end if;
end $$;
reset role;
rollback;
select 'all SQL permission assertions passed; fixture transaction rolled back' as outcome;
