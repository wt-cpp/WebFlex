create table public.wf_state (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (length(key) between 1 and 120 and left(key,3) = 'wf-'),
  value jsonb not null check (octet_length(value::text) <= 524288),
  primary key (owner,key)
);
create table public.wf_access (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('user','media','admin','blocked'))
);
create table public.wf_settings (
  id boolean primary key default true check (id),
  featured text not null default '',
  disabled text[] not null default '{}'
);
alter table public.wf_state enable row level security;
alter table public.wf_access enable row level security;
alter table public.wf_settings enable row level security;
revoke all on public.wf_state, public.wf_access, public.wf_settings from public, anon, authenticated;
grant select, insert, update on public.wf_state to authenticated;
grant select, insert, update on public.wf_access, public.wf_settings to service_role;
create policy own_profile on public.wf_state for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
