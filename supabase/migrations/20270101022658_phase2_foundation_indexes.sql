-- Development follow-up: advisor findings, preserve intentional private outbox deny-by-default.
alter policy profiles_own_insert on public.user_profiles with check (
 user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')<>'true'
);
alter policy roles_self_activate on public.user_roles with check (
 user_id=(select auth.uid()) and role in ('client','stylist') and coalesce((select auth.jwt())->>'is_anonymous','false')<>'true'
);
create index approval_events_actor_idx on public.listing_approval_events(actor_id);
create index approval_events_revision_fk_idx on public.listing_approval_events(stylist_id,revision_id);
create index published_listing_revision_fk_idx on public.published_listings(stylist_id,revision_id);
create index approval_reviewed_revision_fk_idx on public.stylist_approvals(stylist_id,reviewed_revision_id);
