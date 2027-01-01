-- Development only: synthetic identities and signed-claim simulation, no email, rollback.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at,created_at,updated_at,is_anonymous,banned_until,deleted_at) values
 ('b1000000-0000-4000-8000-000000000001','tg-verified@example.invalid','authenticated','authenticated',now(),now(),now(),false,null,null),
 ('b1000000-0000-4000-8000-000000000002','tg-unverified@example.invalid','authenticated','authenticated',null,now(),now(),false,null,null),
 ('b1000000-0000-4000-8000-000000000003','tg-banned@example.invalid','authenticated','authenticated',now(),now(),now(),false,now()+interval '1 day',null),
 ('b1000000-0000-4000-8000-000000000004','tg-anonymous@example.invalid','authenticated','authenticated',now(),now(),now(),true,null,null),
 ('b1000000-0000-4000-8000-000000000005','tg-deleted@example.invalid','authenticated','authenticated',now(),now(),now(),false,null,now());
insert into public.user_roles(user_id,role)
select id,'client' from auth.users where id::text like 'b1000000-0000-4000-8000-00000000000%';
insert into public.user_profiles(user_id,first_name,last_name)
select id,'Synthetic','Account' from auth.users where id::text like 'b1000000-0000-4000-8000-00000000000%';
set local role authenticated;
-- Existing account columns are readable only when verified and active.
do $$
declare actor uuid;
begin
 for actor in select unnest(array[
 'b1000000-0000-4000-8000-000000000002'::uuid,
 'b1000000-0000-4000-8000-000000000003'::uuid,
 'b1000000-0000-4000-8000-000000000004'::uuid,
 'b1000000-0000-4000-8000-000000000005'::uuid,
 'b1000000-0000-4000-8000-000000000006'::uuid
 ]) loop
  perform set_config('request.jwt.claim.sub',actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','is_anonymous',false)::text,true);
  if exists(select 1 from public.user_profiles) or exists(select 1 from public.user_roles) then raise exception 'FAIL inactive account read'; end if;
  begin insert into public.user_roles(user_id,role) values(actor,'stylist');raise exception 'FAIL inactive account role insert';exception when insufficient_privilege then null;end;
 end loop;
end $$;
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if (select count(*) from public.user_profiles)<>1 then raise exception 'FAIL verified own account read'; end if;
 insert into public.user_roles(user_id,role) values(auth.uid(),'stylist') on conflict do nothing;
 if (select count(*) from public.user_roles)<>2 then raise exception 'FAIL verified dual role';end if;
 begin insert into public.user_roles(user_id,role) values(auth.uid(),'platform_admin');raise exception 'FAIL admin escalation';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Account banned AFTER token issuance/role grant; same synthetic claims must stop data access.
update auth.users set banned_until=now()+interval '1 day' where id='b1000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 if exists(select 1 from public.user_profiles) then raise exception 'FAIL banned existing token read';end if;
end $$;
reset role;
rollback;
select 'verified-account SQL assertions passed; synthetic fixtures rolled back' as outcome;
