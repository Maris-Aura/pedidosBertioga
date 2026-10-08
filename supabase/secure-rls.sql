-- Trava leitura pública. O app no servidor usa a service_role.
-- Rode no SQL Editor depois de cadastrar SUPABASE_SERVICE_ROLE_KEY no Vercel.

create table if not exists public.app_store_state (
  store_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_orders enable row level security;
alter table public.store_admins enable row level security;
alter table public.app_store_state enable row level security;

drop policy if exists "app_orders_server" on public.app_orders;
drop policy if exists "store_admins_server" on public.store_admins;
drop policy if exists "app_store_state_server" on public.app_store_state;

revoke all on public.app_orders from anon, authenticated;
revoke all on public.store_admins from anon, authenticated;
revoke all on public.app_store_state from anon, authenticated;
