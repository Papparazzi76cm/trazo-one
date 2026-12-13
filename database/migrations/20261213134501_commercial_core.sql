begin;
create table public.commercial_deals (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 property_id uuid references public.properties(id) on delete set null,
 owner_id uuid references public.leads(id) on delete set null,
 title text not null check (char_length(btrim(title)) between 1 and 160),
 reference text check (char_length(reference)<=60),
 country text not null default 'PY' check (country in ('PY','ES')),
 currency text not null default 'PYG' check (currency in ('PYG','USD','EUR')),
 stage text not null default 'captacion' check(stage in ('captacion','valoracion','encargo','comercializacion','negociacion','reserva','cierre','cerrado','perdido')),
 next_action text check (char_length(btrim(next_action)) between 1 and 220),
 next_action_at timestamptz,
 summary text check (char_length(summary)<=2500),
 archived_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,user_id),
 check ((next_action is null)=(next_action_at is null)),
 check (archived_at is not null or stage in ('cerrado','perdido') or next_action is not null)
);
create index commercial_deals_owner_property on public.commercial_deals(user_id,property_id);
create index commercial_deals_owner_action on public.commercial_deals(user_id,next_action_at) where archived_at is null;
create table public.commercial_tasks (
 id uuid primary key default gen_random_uuid(),
 deal_id uuid not null,
 user_id uuid not null,
 title text not null check (char_length(btrim(title)) between 1 and 180),
 due_at timestamptz not null,
 done_at timestamptz,
 created_at timestamptz not null default now(),
 foreign key(deal_id,user_id) references public.commercial_deals(id,user_id) on delete cascade
);
create index commercial_tasks_open on public.commercial_tasks(user_id,due_at) where done_at is null;
create table public.commercial_events (
 id uuid primary key default gen_random_uuid(),
 deal_id uuid not null,
 user_id uuid not null,
 kind text not null check(kind in ('nota','alta','fase','plan','vinculos','archivo','tarea')),
 detail text not null check(char_length(btrim(detail)) between 1 and 1600),
 created_at timestamptz not null default now(),
 foreign key(deal_id,user_id) references public.commercial_deals(id,user_id) on delete cascade
);
create index commercial_events_timeline on public.commercial_events(deal_id,user_id,created_at desc);
alter table public.commercial_deals enable row level security;
alter table public.commercial_tasks enable row level security;
alter table public.commercial_events enable row level security;
revoke all on public.commercial_deals,public.commercial_tasks,public.commercial_events from public,anon,authenticated;
grant select,insert,update on public.commercial_deals,public.commercial_tasks to authenticated;
grant select,insert on public.commercial_events to authenticated;
create policy commercial_deals_select on public.commercial_deals for select to authenticated using ((select auth.uid())=user_id);
create policy commercial_deals_insert on public.commercial_deals for insert to authenticated with check ((select auth.uid())=user_id);
create policy commercial_deals_update on public.commercial_deals for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy commercial_tasks_select on public.commercial_tasks for select to authenticated using ((select auth.uid())=user_id);
create policy commercial_tasks_insert on public.commercial_tasks for insert to authenticated with check ((select auth.uid())=user_id);
create policy commercial_tasks_update on public.commercial_tasks for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy commercial_events_select on public.commercial_events for select to authenticated using ((select auth.uid())=user_id);
create policy commercial_events_insert on public.commercial_events for insert to authenticated with check ((select auth.uid())=user_id);

create function public.commercial_validate_deal() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.property_id is not null and not exists(select 1 from public.properties p where p.id=new.property_id and p.user_id=new.user_id) then
  raise exception 'El inmueble no pertenece a esta cuenta' using errcode='23514';
 end if;
 if new.owner_id is not null and not exists(select 1 from public.leads p where p.id=new.owner_id and p.user_id=new.user_id) then
  raise exception 'El propietario no pertenece a esta cuenta' using errcode='23514';
 end if;
 new.updated_at=now();
 return new;
end $$;
create trigger commercial_validate_deal before insert or update on public.commercial_deals for each row execute function public.commercial_validate_deal();

create function public.commercial_record_deal() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values (new.id,new.user_id,'alta','Expediente creado');
  return new;
 end if;
 if old.stage is distinct from new.stage then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values(new.id,new.user_id,'fase','Cambio de etapa: '||old.stage||' → '||new.stage);
 end if;
 if old.next_action is distinct from new.next_action or old.next_action_at is distinct from new.next_action_at then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values(new.id,new.user_id,'plan','Próximo paso: '||coalesce(new.next_action,'sin próximo paso'));
 end if;
 if old.property_id is distinct from new.property_id or old.owner_id is distinct from new.owner_id then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values(new.id,new.user_id,'vinculos','Vínculos con propietario o inmueble actualizados');
 end if;
 if old.archived_at is distinct from new.archived_at then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values(new.id,new.user_id,'archivo',case when new.archived_at is null then 'Expediente restaurado' else 'Expediente archivado' end);
 end if;
 return new;
end $$;
create trigger commercial_record_deal after insert or update on public.commercial_deals for each row execute function public.commercial_record_deal();

create function public.commercial_record_task() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values(new.deal_id,new.user_id,'tarea','Tarea creada: '||new.title);
 elsif new.done_at is not null and old.done_at is null then
  insert into public.commercial_events(deal_id,user_id,kind,detail) values(new.deal_id,new.user_id,'tarea','Tarea completada: '||new.title);
 end if;
 return new;
end $$;
create trigger commercial_record_task after insert or update on public.commercial_tasks for each row execute function public.commercial_record_task();
revoke all on function public.commercial_validate_deal(),public.commercial_record_deal(),public.commercial_record_task() from public,anon,authenticated;
commit;
