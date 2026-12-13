begin;

create table public.commercial_publications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deal_id uuid not null,
  property_id uuid references public.properties(id) on delete set null,
  channel text not null check (length(btrim(channel)) between 1 and 80),
  channel_key text generated always as (lower(btrim(channel))) stored,
  status text not null default 'draft' check (status in ('draft','ready','published','price_pending','withdraw_pending','withdrawn','rejected')),
  target_url text check (target_url is null or (length(target_url) <= 1500 and target_url ~* '^https://[^[:space:]]+$')),
  external_ref text check (length(external_ref) <= 120),
  observed_price numeric(18,2) check (observed_price >= 0),
  observed_currency text check (observed_currency in ('PYG','USD','EUR')),
  confirmed_at timestamptz,
  note text not null default '' check (length(note) <= 1600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (deal_id,user_id) references public.commercial_deals(id,user_id) on delete cascade,
  unique (user_id,deal_id,channel_key),
  check ((observed_price is null) = (observed_currency is null)),
  check (status <> 'published' or ((target_url is not null or nullif(btrim(external_ref),'') is not null) and confirmed_at is not null)),
  check (status <> 'withdrawn' or confirmed_at is not null)
);
create index commercial_publications_property_idx on public.commercial_publications(user_id,property_id);

create table public.commercial_demands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid references public.leads(id) on delete set null,
  label text not null check (length(btrim(label)) between 1 and 120),
  operation text not null check (operation in ('Venta','Alquiler')),
  property_type text check (length(property_type) <= 60),
  country text not null check (length(btrim(country)) between 1 and 80),
  areas text not null default '' check (length(areas) <= 240),
  budget_min numeric(18,2) check (budget_min > 0),
  budget_max numeric(18,2) not null check (budget_max > 0),
  currency text not null check (currency in ('PYG','USD','EUR')),
  bedrooms_min integer check (bedrooms_min between 0 and 30),
  area_min numeric(10,2) check (area_min > 0),
  financing text not null default 'Sin calificar' check (financing in ('Sin calificar','Contado','Preaprobada','Pendiente')),
  urgency text not null default 'Flexible' check (urgency in ('Flexible','Este mes','Esta semana')),
  requirements text not null default '' check (length(requirements) <= 1200),
  status text not null default 'active' check (status in ('active','paused','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,user_id),
  check (budget_min is null or budget_min <= budget_max)
);
create index commercial_demands_user_status_idx on public.commercial_demands(user_id,status,updated_at desc);
create index commercial_demands_contact_idx on public.commercial_demands(contact_id);

create table public.commercial_shortlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deal_id uuid not null,
  demand_id uuid not null,
  property_id uuid references public.properties(id) on delete set null,
  status text not null default 'shortlisted' check (status in ('shortlisted','shared','interested','not_interested','withdrawn')),
  note text not null default '' check (length(note) <= 1200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (deal_id,user_id) references public.commercial_deals(id,user_id) on delete cascade,
  foreign key (demand_id,user_id) references public.commercial_demands(id,user_id) on delete cascade,
  unique (user_id,deal_id,demand_id,property_id)
);
create index commercial_shortlist_demand_idx on public.commercial_shortlist(demand_id,user_id);
create index commercial_shortlist_property_idx on public.commercial_shortlist(property_id,user_id);

alter table public.commercial_publications enable row level security;
alter table public.commercial_demands enable row level security;
alter table public.commercial_shortlist enable row level security;
revoke all on public.commercial_publications, public.commercial_demands, public.commercial_shortlist from anon, public;
grant select,insert,update on public.commercial_publications, public.commercial_demands, public.commercial_shortlist to authenticated;

create policy publication_own_select on public.commercial_publications for select to authenticated using (user_id=(select auth.uid()));
create policy publication_own_insert on public.commercial_publications for insert to authenticated with check (
 user_id=(select auth.uid()) and property_id is not null and exists (
   select 1 from public.properties p where p.id=commercial_publications.property_id and p.user_id=(select auth.uid())
 ) and exists (
   select 1 from public.commercial_deals d where d.id=commercial_publications.deal_id and d.user_id=(select auth.uid()) and d.property_id=commercial_publications.property_id
 )
);
create policy publication_own_update on public.commercial_publications for update to authenticated using (user_id=(select auth.uid())) with check (
 user_id=(select auth.uid()) and (property_id is null or (exists (
   select 1 from public.properties p where p.id=commercial_publications.property_id and p.user_id=(select auth.uid())
 ) and exists (
   select 1 from public.commercial_deals d where d.id=commercial_publications.deal_id and d.user_id=(select auth.uid()) and d.property_id=commercial_publications.property_id
 )))
);

create policy demand_own_select on public.commercial_demands for select to authenticated using (user_id=(select auth.uid()));
create policy demand_own_insert on public.commercial_demands for insert to authenticated with check (
 user_id=(select auth.uid()) and (contact_id is null or exists(select 1 from public.leads l where l.id=commercial_demands.contact_id and l.user_id=(select auth.uid())))
);
create policy demand_own_update on public.commercial_demands for update to authenticated using (user_id=(select auth.uid())) with check (
 user_id=(select auth.uid()) and (contact_id is null or exists(select 1 from public.leads l where l.id=commercial_demands.contact_id and l.user_id=(select auth.uid())))
);

create policy shortlist_own_select on public.commercial_shortlist for select to authenticated using (user_id=(select auth.uid()));
create policy shortlist_own_insert on public.commercial_shortlist for insert to authenticated with check (
 user_id=(select auth.uid()) and property_id is not null and exists (
  select 1 from public.properties p where p.id=commercial_shortlist.property_id and p.user_id=(select auth.uid())
 ) and exists (
  select 1 from public.commercial_deals d where d.id=commercial_shortlist.deal_id and d.user_id=(select auth.uid()) and d.property_id=commercial_shortlist.property_id
 )
);
create policy shortlist_own_update on public.commercial_shortlist for update to authenticated using (user_id=(select auth.uid())) with check (
 user_id=(select auth.uid()) and (property_id is null or (exists (
  select 1 from public.properties p where p.id=commercial_shortlist.property_id and p.user_id=(select auth.uid())
 ) and exists (
  select 1 from public.commercial_deals d where d.id=commercial_shortlist.deal_id and d.user_id=(select auth.uid()) and d.property_id=commercial_shortlist.property_id
 )))
);
notify pgrst, 'reload schema';
commit;
