begin;
create table public.property_showcases (
 property_id uuid primary key references public.properties(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 slug text not null unique check(slug ~ '^[a-z0-9][a-z0-9-]{9,89}$'),
 draft jsonb not null default '{}'::jsonb check(jsonb_typeof(draft)='object' and octet_length(draft::text)<=20000),
 published_snapshot jsonb check(published_snapshot is null or (jsonb_typeof(published_snapshot)='object' and octet_length(published_snapshot::text)<=48000)),
 published_at timestamptz,
 updated_at timestamptz not null default now(),
 check((published_snapshot is null)=(published_at is null))
);
create index property_showcases_owner on public.property_showcases(user_id,updated_at desc);
alter table public.property_showcases enable row level security;
revoke all on public.property_showcases from public,anon,authenticated;
grant select,insert on public.property_showcases to authenticated;
grant update(draft,published_snapshot,published_at,updated_at) on public.property_showcases to authenticated;
grant select on public.property_showcases to service_role;
create policy property_showcases_read on public.property_showcases for select to authenticated using ((select auth.uid())=user_id);
create policy property_showcases_insert on public.property_showcases for insert to authenticated with check(
 (select auth.uid())=user_id and exists(select 1 from public.properties p where p.id=property_showcases.property_id and p.user_id=(select auth.uid()))
);
create policy property_showcases_update on public.property_showcases for update to authenticated using ((select auth.uid())=user_id) with check(
 (select auth.uid())=user_id and exists(select 1 from public.properties p where p.id=property_showcases.property_id and p.user_id=(select auth.uid()))
);
notify pgrst,'reload schema';
commit;
