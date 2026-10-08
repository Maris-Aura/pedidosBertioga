-- Credenciais da API PicPay Empresas. Cole no SQL Editor do Supabase.

create table if not exists public.store_picpay (
  store_id text primary key,
  client_id text not null,
  client_secret text not null,
  seller_token text not null,
  updated_at timestamptz not null default now()
);

alter table public.store_picpay enable row level security;

drop policy if exists "store_picpay_server" on public.store_picpay;
create policy "store_picpay_server" on public.store_picpay
  for all using (true) with check (true);
