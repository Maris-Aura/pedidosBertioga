create table if not exists public.app_store_state (
  store_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_store_state enable row level security;

drop policy if exists "app_store_state_server" on public.app_store_state;
create policy "app_store_state_server" on public.app_store_state
  for all using (true) with check (true);
