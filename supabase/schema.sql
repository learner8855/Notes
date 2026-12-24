-- ClientDesk: one row of app data per signed-in user, locked to its owner.
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.app_state (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

create policy "owner can read"   on public.app_state for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "owner can insert" on public.app_state for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "owner can update" on public.app_state for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "owner can delete" on public.app_state for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Let signed-in users reach this one table through the Data API (RLS above still limits them
-- to their own row). Visitors who are not signed in get no access.
revoke all on public.app_state from anon;
grant select, insert, update, delete on public.app_state to authenticated;
