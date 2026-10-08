-- Credenciais do Mercado Pago por loja. Cole no SQL Editor do Supabase.

create table if not exists public.store_mercadopago (
  store_id text primary key,
  public_key text not null,
  access_token text not null,
  webhook_secret text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.store_mercadopago enable row level security;

drop policy if exists "store_mercadopago_server" on public.store_mercadopago;
create policy "store_mercadopago_server" on public.store_mercadopago
  for all using (true) with check (true);
