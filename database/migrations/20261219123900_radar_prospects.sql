-- El radar es personal y no comparte registros con Cartera ni Expedientes.
create table public.radar_prospects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_url text not null check (
    length(source_url) between 14 and 900
    and source_url ~ '^https://[a-z0-9][a-z0-9.-]+\.[a-z][a-z0-9-]+/[^[:space:]<>]*$'
  ),
  country text not null check (country in ('AR','BO','CL','CO','CR','CU','DO','EC','ES','GT','HN','MX','NI','PA','PE','PR','PY','SV','UY','VE')),
  city text not null check (length(btrim(city)) between 2 and 90),
  title text not null check (length(btrim(title)) between 1 and 150),
  neighborhood text not null check (length(btrim(neighborhood)) between 1 and 90),
  property_type text not null check (property_type in ('Casa','Departamento')),
  owner_evidence text not null check (length(btrim(owner_evidence)) between 4 and 80),
  price numeric(15,2) check (price > 0),
  currency text not null default 'USD' check (currency in ('EUR','USD','ARS','BOB','CLP','COP','CRC','CUP','DOP','GTQ','HNL','MXN','NIO','PAB','PEN','PYG','SVC','UYU','VES','UF')),
  bedrooms smallint check (bedrooms between 0 and 100),
  bathrooms smallint check (bathrooms between 0 and 100),
  area numeric(10,2) check (area > 0),
  listing_date date,
  checked_date date,
  stage text not null default 'new' check (stage in ('new','contact','response','visit','proposal','won','closed')),
  followup_date date,
  next_action text not null default '' check (length(next_action) <= 200),
  notes text not null default '' check (length(notes) <= 4000),
  history jsonb not null default '[]'::jsonb check (
    case when jsonb_typeof(history) = 'array'
    then jsonb_array_length(history) <= 20 and length(history::text) <= 24000 else false end
  ),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id,source_url)
);
create index radar_prospects_owner_recent on public.radar_prospects (user_id, created_at desc, id);
alter table public.radar_prospects enable row level security;
revoke all on public.radar_prospects from public, anon, authenticated;
grant select,insert,update on public.radar_prospects to authenticated;
create policy radar_select_own on public.radar_prospects for select to authenticated using ((select auth.uid()) = user_id);
create policy radar_insert_own on public.radar_prospects for insert to authenticated with check ((select auth.uid()) = user_id);
create policy radar_update_own on public.radar_prospects for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Cuota separada del estudio de fotografía, transcripción y demás módulos.
create schema one_radar_private;
revoke all on schema one_radar_private from public, anon, authenticated;
grant usage on schema one_radar_private to authenticated;
create table one_radar_private.search_quota (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day date not null,
  used integer not null check (used between 1 and 8)
);
alter table one_radar_private.search_quota enable row level security;
revoke all on one_radar_private.search_quota from public, anon, authenticated;
create function one_radar_private.reserve_search() returns boolean language plpgsql volatile
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_day date := (statement_timestamp() at time zone 'UTC')::date;
  accepted integer;
begin
  if uid is null then return false; end if;
  insert into one_radar_private.search_quota(user_id, day, used) values(uid, utc_day, 1)
    on conflict (user_id) do update set
      day = excluded.day,
      used = case when one_radar_private.search_quota.day = excluded.day then one_radar_private.search_quota.used + 1 else 1 end
    where one_radar_private.search_quota.day <> excluded.day or one_radar_private.search_quota.used < 8
    returning used into accepted;
  return accepted is not null;
end;
$$;
revoke all on function one_radar_private.reserve_search() from public, anon, authenticated;
grant execute on function one_radar_private.reserve_search() to authenticated;
create function public.reserve_radar_search() returns boolean language sql volatile security invoker
set search_path = '' as $$ select one_radar_private.reserve_search(); $$;
revoke all on function public.reserve_radar_search() from public, anon, authenticated;
grant execute on function public.reserve_radar_search() to authenticated;
