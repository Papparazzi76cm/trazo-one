-- Additive, tenant-scoped owner mandates and sourced market comparables.
begin;
create table if not exists public.commercial_mandates (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 deal_id uuid not null,
 country text not null check (country in ('PY','ES')),
 status text not null default 'borrador' check(status in ('borrador','propuesto','activo','vencido','renovado','cancelado')),
 exclusivity text not null default 'pendiente' check(exclusivity in ('pendiente','exclusivo','no_exclusivo')),
 start_on date, end_on date,
 initial_price numeric(18,2) check(initial_price > 0),
 currency text not null check(currency in ('PYG','USD','EUR')),
 fee_basis text check(fee_basis in ('porcentaje','fijo')),
 fee_value numeric(18,2) check(fee_value >= 0),
 coowner_ids uuid[] not null default '{}' check(cardinality(coowner_ids) <= 20),
 authorization_notes text not null default '' check(char_length(authorization_notes)<=1500),
 checklist jsonb not null default '{}' check(jsonb_typeof(checklist)='object'),
 strategy text not null default '' check(char_length(strategy)<=2000),
 next_step text not null default '' check(char_length(next_step)<=300),
 subject_area numeric(12,2) check(subject_area>0),
 area_basis text not null default 'construida' check(area_basis in ('construida','util','terreno')),
 created_at timestamptz not null default now(),
 foreign key(deal_id,user_id) references public.commercial_deals(id,user_id) on delete cascade,
 check(end_on is null or start_on is null or end_on >= start_on),
 check(fee_basis is distinct from 'porcentaje' or fee_value <= 100),
 check((fee_basis is null) = (fee_value is null))
);
create index if not exists commercial_mandates_owner_deal_newest_idx on public.commercial_mandates(user_id,deal_id,created_at desc,id);
alter table public.commercial_mandates enable row level security;
revoke all on table public.commercial_mandates from anon, public;
grant select,insert on table public.commercial_mandates to authenticated;
drop policy if exists commercial_mandates_read_own on public.commercial_mandates;
create policy commercial_mandates_read_own on public.commercial_mandates for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists commercial_mandates_insert_own on public.commercial_mandates;
create policy commercial_mandates_insert_own on public.commercial_mandates for insert to authenticated with check ((select auth.uid())=user_id);

create table if not exists public.commercial_comparables (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 deal_id uuid not null,
 title text not null check(char_length(btrim(title)) between 1 and 180),
 location text not null check(char_length(btrim(location)) between 1 and 220),
 source_url text not null check(length(source_url)<=1000 and source_url ~ '^https?://[^/ ]+'),
 observed_on date not null,
 price_type text not null check(price_type in ('oferta','cierre')),
 price_amount numeric(18,2) not null check(price_amount > 0),
 currency text not null check(currency in ('PYG','USD','EUR')),
 area numeric(12,2) not null check(area>0),
 area_basis text not null check(area_basis in ('construida','util','terreno')),
 adjustment_percent numeric(6,2) not null default 0 check(adjustment_percent between -50 and 50),
 adjustment_reason text not null default '' check(char_length(adjustment_reason)<=600),
 excluded_reason text not null default '' check(char_length(excluded_reason)<=600),
 archived_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(deal_id,user_id) references public.commercial_deals(id,user_id) on delete cascade,
 check(adjustment_percent=0 or length(btrim(adjustment_reason))>0)
);
create index if not exists commercial_comparables_owner_deal_idx on public.commercial_comparables(user_id,deal_id,created_at desc) where archived_at is null;
alter table public.commercial_comparables enable row level security;
revoke all on table public.commercial_comparables from anon, public;
grant select,insert,update on table public.commercial_comparables to authenticated;
drop policy if exists commercial_comparables_read_own on public.commercial_comparables;
create policy commercial_comparables_read_own on public.commercial_comparables for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists commercial_comparables_insert_own on public.commercial_comparables;
create policy commercial_comparables_insert_own on public.commercial_comparables for insert to authenticated with check ((select auth.uid())=user_id);
drop policy if exists commercial_comparables_update_own on public.commercial_comparables;
create policy commercial_comparables_update_own on public.commercial_comparables for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
