-- Noteit: super admin + view-only users with per-user issue permissions.
-- Run once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Safe to run again. The super admin is the account that owns the tracker with the most tickets;
-- the last line shows its email so you can confirm it is yours.

begin;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.app_admins enable row level security;   -- no policies: not reachable from the website
revoke all on public.app_admins from anon, authenticated;

insert into public.app_admins (user_id)
select s.user_id from public.app_state s
where not exists (select 1 from public.app_admins)
order by jsonb_array_length(coalesce(s.data -> 'tickets', '[]'::jsonb)) desc
limit 1;

do $$ begin
  if not exists (select 1 from public.app_admins) then
    raise exception 'No tracker found to make super admin. Sign in to Noteit once, then run this again.';
  end if;
end $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.app_admins where user_id = auth.uid()) $$;

create table if not exists public.members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  active     boolean not null default true,
  categories text[] not null default '{}',
  creators   text[] not null default '{}',
  assignees  text[] not null default '{}',
  clients    text[] not null default '{}',
  ids        text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.members enable row level security;
drop policy if exists "admin manages members" on public.members;
create policy "admin manages members" on public.members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.members from anon;
grant select, insert, update, delete on public.members to authenticated;

-- Only the super admin may read or write tracker data directly.
drop policy if exists "owner can read"   on public.app_state;
drop policy if exists "owner can insert" on public.app_state;
drop policy if exists "owner can update" on public.app_state;
drop policy if exists "owner can delete" on public.app_state;
create policy "owner can read"   on public.app_state for select to authenticated
  using ((select auth.uid()) = user_id and public.is_admin());
create policy "owner can insert" on public.app_state for insert to authenticated
  with check ((select auth.uid()) = user_id and public.is_admin());
create policy "owner can update" on public.app_state for update to authenticated
  using ((select auth.uid()) = user_id and public.is_admin())
  with check ((select auth.uid()) = user_id and public.is_admin());
create policy "owner can delete" on public.app_state for delete to authenticated
  using ((select auth.uid()) = user_id and public.is_admin());

create or replace function public.my_access() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when public.is_admin() then 'admin'
    when exists (select 1 from public.members where user_id = auth.uid() and active) then 'member'
    else 'none'
  end
$$;

-- Lets the super admin link an existing sign-in account by email.
create or replace function public.admin_find_user(p_email text) returns uuid
language sql stable security definer set search_path = ''
as $$ select id from auth.users where public.is_admin() and lower(email) = lower(trim(p_email)) limit 1 $$;

-- What a user sees: matching tickets, and only the listed fields (no remarks, notes or mail log).
-- Within one column any ticked value matches; across columns all must match; listed IDs are added.
create or replace function public.member_view() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with m as (
    select * from public.members where user_id = auth.uid() and active
  ),
  src as (
    select s.data from public.app_state s join public.app_admins a on a.user_id = s.user_id limit 1
  ),
  t as (
    select x from m
    cross join src
    cross join lateral jsonb_array_elements(coalesce(src.data -> 'tickets', '[]'::jsonb)) x
    where coalesce(x ->> 'ref', '') = any (m.ids)
       or (
         cardinality(m.categories) + cardinality(m.creators) + cardinality(m.assignees) + cardinality(m.clients) > 0
         and (cardinality(m.categories) = 0 or coalesce(x ->> 'category', '')  = any (m.categories))
         and (cardinality(m.creators)   = 0 or coalesce(x ->> 'createdBy', '') = any (m.creators))
         and (cardinality(m.assignees)  = 0 or coalesce(x ->> 'assignee', '')  = any (m.assignees))
         and (cardinality(m.clients)    = 0 or coalesce(x ->> 'clientId', '')  = any (m.clients))
       )
  )
  select jsonb_build_object(
    'tickets', coalesce((select jsonb_agg(jsonb_build_object(
        'ref', x ->> 'ref', 'title', x ->> 'title', 'clientId', x ->> 'clientId',
        'category', x ->> 'category', 'status', coalesce(nullif(x ->> 'hdStatus', ''), x ->> 'status'),
        'priority', x ->> 'priority', 'assignee', x ->> 'assignee', 'createdBy', x ->> 'createdBy',
        'created', x ->> 'created', 'due', x ->> 'due')) from t), '[]'::jsonb),
    'clients', coalesce((select jsonb_agg(jsonb_build_object('id', c ->> 'id', 'name', c ->> 'name'))
        from src cross join lateral jsonb_array_elements(coalesce(src.data -> 'clients', '[]'::jsonb)) c
        where c ->> 'id' in (select x ->> 'clientId' from t)), '[]'::jsonb),
    'hdBase', (select data -> 'prefs' ->> 'hdBase' from src)
  )
  from m
$$;

revoke execute on function public.is_admin(), public.my_access(), public.admin_find_user(text), public.member_view() from public, anon;
grant  execute on function public.is_admin(), public.my_access(), public.admin_find_user(text), public.member_view() to authenticated;

commit;

select u.email as super_admin from public.app_admins a join auth.users u on u.id = a.user_id;
