-- Complementos / adicionais globais (estilo iFood)
-- Execute no SQL Editor do Supabase.

create extension if not exists "pgcrypto";

create table if not exists public.complement_groups (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  min_quantity int not null default 0,
  max_quantity int not null default 1,
  is_required boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.complement_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.complement_groups(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null default 0,
  description text not null default '',
  is_available boolean not null default true
);

create table if not exists public.product_complement_groups (
  product_id uuid not null references public.products(id) on delete cascade,
  group_id uuid not null references public.complement_groups(id) on delete cascade,
  primary key (product_id, group_id)
);

create index if not exists complement_groups_store_idx
  on public.complement_groups (store_id);

create index if not exists complement_items_group_idx
  on public.complement_items (group_id);

create index if not exists product_complement_groups_group_idx
  on public.product_complement_groups (group_id);

alter table public.complement_groups enable row level security;
alter table public.complement_items enable row level security;
alter table public.product_complement_groups enable row level security;

drop policy if exists "complement_groups_public_read" on public.complement_groups;
create policy "complement_groups_public_read" on public.complement_groups
  for select using (true);

drop policy if exists "complement_items_public_read" on public.complement_items;
create policy "complement_items_public_read" on public.complement_items
  for select using (true);

drop policy if exists "product_complement_groups_public_read" on public.product_complement_groups;
create policy "product_complement_groups_public_read" on public.product_complement_groups
  for select using (true);

comment on table public.complement_groups is
  'Grupos de complementos/adicionais reutilizáveis por loja.';
comment on table public.product_complement_groups is
  'Vínculo N:N produto ↔ grupo de complemento.';
