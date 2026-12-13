begin;
create table public.one_crm_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 provider text not null check (provider in ('executive','cumbre','other')),
 office text not null check (char_length(btrim(office)) between 1 and 120),
 created_at timestamptz not null default now()
);
create unique index one_crm_unique_office on public.one_crm_requests(user_id,provider,lower(btrim(office)));
create table public.one_crm_bindings (
 request_id uuid primary key references public.one_crm_requests(id) on delete cascade,
 agency_ref text not null check (char_length(agency_ref) between 1 and 120),
 agent_ref text not null check (char_length(agent_ref) between 1 and 120),
 scopes text[] not null check (cardinality(scopes) between 1 and 3 and array_position(scopes,null) is null and scopes <@ array['contact','property','activity']),
 expires_at timestamptz not null,
 revoked_at timestamptz
);
create table public.one_crm_inbox (
 request_id uuid not null references public.one_crm_bindings(request_id) on delete cascade,
 kind text not null check(kind in ('contact','property')),
 external_id text not null check(char_length(external_id) between 1 and 120),
 title text not null check(char_length(btrim(title)) between 1 and 180),
 email text check(char_length(email)<=254),
 phone text check(char_length(phone)<=48),
 address text check(char_length(address)<=250),
 price numeric(16,2) check(price>=0),
 currency text check(currency in ('PYG','USD','EUR')),
 operation text check(operation in ('Venta','Alquiler')),
 source_version bigint not null check(source_version>0),
 removed boolean not null default false,
 primary key(request_id, kind, external_id),
 check ((kind='contact' and address is null and price is null and currency is null and operation is null) or
        (kind='property' and email is null and phone is null))
);
create table public.one_crm_outbox (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 entity_kind text not null,
 entity_id text not null,
 activity_kind text not null check(activity_kind in ('visit','follow_up')),
 occurred_at timestamptz not null,
 status text not null default 'queued' check(status in ('queued','sent','failed')),
 foreign key(request_id,entity_kind,entity_id) references public.one_crm_inbox(request_id,kind,external_id) on delete cascade,
 unique(request_id,entity_kind,entity_id,activity_kind,occurred_at)
);
alter table public.one_crm_requests enable row level security;
alter table public.one_crm_bindings enable row level security;
alter table public.one_crm_inbox enable row level security;
alter table public.one_crm_outbox enable row level security;
revoke all on public.one_crm_requests,public.one_crm_bindings,public.one_crm_inbox,public.one_crm_outbox from public,anon,authenticated;
grant select, delete on public.one_crm_requests to authenticated;
grant insert(provider,office) on public.one_crm_requests to authenticated;
grant select on public.one_crm_inbox,public.one_crm_outbox to authenticated;
grant select,insert,update,delete on public.one_crm_requests,public.one_crm_bindings,public.one_crm_inbox,public.one_crm_outbox to service_role;
create policy crm_own_request on public.one_crm_requests for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

-- Cannot be used to bind arbitrary agencies: only the service role manages grants.
create function public.one_crm_can_view(p_request uuid,p_scope text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.one_crm_requests r join public.one_crm_bindings b on b.request_id=r.id
 where r.id=p_request and r.user_id=(select auth.uid()) and b.revoked_at is null and b.expires_at>now() and p_scope=any(b.scopes))
$$;
revoke all on function public.one_crm_can_view(uuid,text) from public,anon,authenticated;
grant execute on function public.one_crm_can_view(uuid,text) to authenticated;
create policy crm_own_inbox on public.one_crm_inbox for select to authenticated
 using (not removed and public.one_crm_can_view(request_id,kind));
create policy crm_own_outbox on public.one_crm_outbox for select to authenticated
 using (public.one_crm_can_view(request_id,'activity') and exists (
   select 1 from public.one_crm_inbox i where i.request_id=one_crm_outbox.request_id and i.kind=one_crm_outbox.entity_kind and i.external_id=one_crm_outbox.entity_id
 ));

create function public.one_crm_status() returns table(request_id uuid,scopes text[])
language sql stable security definer set search_path='' as $$
 select b.request_id,b.scopes from public.one_crm_requests r join public.one_crm_bindings b on r.id=b.request_id
 where r.user_id=(select auth.uid()) and b.revoked_at is null and b.expires_at>now()
$$;
revoke all on function public.one_crm_status() from public,anon,authenticated;
grant execute on function public.one_crm_status() to authenticated;

-- An authorized Trazo-side bridge may stage a versioned, explicitly scoped snapshot. No office-side credentials here.
create function public.one_crm_receive(p_request uuid,p_agency text,p_agent text,p_kind text,p_external text,p_version bigint,p_payload jsonb,p_removed boolean default false) returns boolean
language plpgsql security invoker set search_path='' as $$
declare applied integer;
begin
 if p_kind not in ('contact','property') or p_kind is null or p_removed is null or p_version is null or p_version<=0 or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then
   raise exception 'Registro de conexión inválido';
 end if;
 perform 1 from public.one_crm_bindings where request_id=p_request and agency_ref=p_agency and agent_ref=p_agent
  and revoked_at is null and expires_at>now() and p_kind=any(scopes) for share;
 if not found then raise exception 'Vínculo o permiso inválido' using errcode='42501'; end if;
 insert into public.one_crm_inbox as i(request_id,kind,external_id,source_version,removed,title,email,phone,address,price,currency,operation)
 values(p_request,p_kind,p_external,p_version,p_removed,case when p_removed then 'Retirado' else p_payload->>'title' end,
  case when not p_removed and p_kind='contact' then p_payload->>'email' end,
  case when not p_removed and p_kind='contact' then p_payload->>'phone' end,
  case when not p_removed and p_kind='property' then p_payload->>'address' end,
  case when not p_removed and p_kind='property' then nullif(p_payload->>'price','')::numeric end,
  case when not p_removed and p_kind='property' then p_payload->>'currency' end,
  case when not p_removed and p_kind='property' then p_payload->>'operation' end)
 on conflict (request_id,kind,external_id) do update set source_version=excluded.source_version,removed=excluded.removed,title=excluded.title,
 email=excluded.email,phone=excluded.phone,address=excluded.address,price=excluded.price,currency=excluded.currency,operation=excluded.operation
 where i.source_version<excluded.source_version;
 get diagnostics applied=row_count;
 return applied=1;
end;
$$;
revoke all on function public.one_crm_receive(uuid,text,text,text,text,bigint,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.one_crm_receive(uuid,text,text,text,text,bigint,jsonb,boolean) to service_role;

create function public.one_crm_share_activity(p_request uuid,p_entity_kind text,p_entity_id text,p_activity text,p_when timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; normalized timestamptz:=date_trunc('minute',p_when);
begin
 if p_activity not in ('visit','follow_up') or p_activity is null or p_when is null or p_when>now()+interval '1 minute' or p_when<now()-interval '30 days' then
   raise exception 'Actividad inválida';
 end if;
 if not public.one_crm_can_view(p_request,'activity') or not public.one_crm_can_view(p_request,p_entity_kind) then
   raise exception 'Vínculo o permiso inválido' using errcode='42501';
 end if;
 perform 1 from public.one_crm_inbox where request_id=p_request and kind=p_entity_kind and external_id=p_entity_id and not removed for share;
 if not found then raise exception 'Registro no disponible'; end if;
 insert into public.one_crm_outbox(request_id,entity_kind,entity_id,activity_kind,occurred_at)
 values(p_request,p_entity_kind,p_entity_id,p_activity,normalized)
 on conflict do nothing returning id into result;
 if result is null then select id into result from public.one_crm_outbox where request_id=p_request and entity_kind=p_entity_kind and entity_id=p_entity_id and activity_kind=p_activity and occurred_at=normalized; end if;
 return result;
end;
$$;
revoke all on function public.one_crm_share_activity(uuid,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.one_crm_share_activity(uuid,text,text,text,timestamptz) to authenticated;

-- Trazo-only delivery interface. The future worker must use the event ID as the destination idempotency key.
create function public.one_crm_pending(p_request uuid,p_agency text,p_agent text)
returns table(id uuid,entity_kind text,entity_id text,activity_kind text,occurred_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select o.id,o.entity_kind,o.entity_id,o.activity_kind,o.occurred_at
 from public.one_crm_outbox o join public.one_crm_bindings b on b.request_id=o.request_id
 join public.one_crm_inbox i on i.request_id=o.request_id and i.kind=o.entity_kind and i.external_id=o.entity_id
 where o.request_id=p_request and b.agency_ref=p_agency and b.agent_ref=p_agent
 and b.revoked_at is null and b.expires_at>now() and 'activity'=any(b.scopes) and i.kind=any(b.scopes)
 and not i.removed and o.status='queued'
 order by o.occurred_at,o.id limit 100
$$;
revoke all on function public.one_crm_pending(uuid,text,text) from public,anon,authenticated;
grant execute on function public.one_crm_pending(uuid,text,text) to service_role;
create function public.one_crm_ack(p_request uuid,p_agency text,p_agent text,p_event uuid) returns boolean
language sql volatile security invoker set search_path='' as $$
 with acknowledged as (
   update public.one_crm_outbox o set status='sent'
   from public.one_crm_bindings b where o.request_id=b.request_id and b.request_id=p_request
   and b.agency_ref=p_agency and b.agent_ref=p_agent and o.id=p_event and o.status='queued'
   returning o.id
 )
 select exists(select 1 from acknowledged)
$$;
revoke all on function public.one_crm_ack(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.one_crm_ack(uuid,text,text,uuid) to service_role;

-- Manual copies are independent of agency bindings and can be created only by the logged-in owner.
create function public.one_crm_import(p_kind text,p_rows jsonb,p_preview boolean default true) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare u uuid:=auth.uid(); item jsonb; n int:=0; title_v text; email_v text; phone_v text; address_v text; op_v text;
 currency_v text; price_v numeric; index_v int:=0; result jsonb:='[]'; flag text; keys text[];
 used_keys text[]:=array[]::text[];
begin
 if u is null then raise exception 'Sesión requerida' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('contact','property') or p_preview is null or p_rows is null or jsonb_typeof(p_rows)<>'array' or octet_length(p_rows::text)>200000 then
   raise exception 'Importación inválida';
 end if;
 if jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'Importa entre 1 y 200 filas por lote'; end if;
 if not p_preview then perform pg_advisory_xact_lock(hashtextextended(u::text || ':one-import',0)); end if;
 for item in select value from jsonb_array_elements(p_rows) loop
   index_v:=index_v+1; flag:='new'; keys:=array[]::text[]; price_v:=null;
   title_v:=btrim(coalesce(item->>'title','')); email_v:=nullif(lower(btrim(item->>'email')),''); phone_v:=nullif(btrim(item->>'phone'),'');
   address_v:=nullif(btrim(item->>'address'),''); op_v:=item->>'operation'; currency_v:=nullif(item->>'currency','');
   if title_v='' or char_length(title_v)>180 then flag:='title';
   elsif p_kind='contact' then
     if email_v is not null and (char_length(email_v)>254 or email_v !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then flag:='email';
     elsif phone_v is not null and (char_length(phone_v)>48 or length(regexp_replace(phone_v,'[^0-9]','','g')) not between 7 and 16) then flag:='phone';
     elsif email_v is null and phone_v is null then flag:='contact';
     else
       if email_v is not null then keys:=keys || ('e:' || email_v); end if;
       if phone_v is not null then keys:=keys || ('p:' || regexp_replace(phone_v,'[^0-9]','','g')); end if;
       if keys && used_keys or exists(select 1 from public.leads l where l.user_id=u and
        ((email_v is not null and lower(btrim(l.email))=email_v) or
         (phone_v is not null and regexp_replace(l.phone,'[^0-9]','','g')=regexp_replace(phone_v,'[^0-9]','','g')))) then flag:='duplicate';
       end if;
     end if;
   else
     if address_v is null or char_length(address_v)>250 then flag:='address';
     elsif op_v is null or op_v not in ('Venta','Alquiler') then flag:='operation';
     elsif currency_v is not null and currency_v not in ('PYG','USD','EUR') then flag:='currency';
     elsif nullif(item->>'price','') is not null then
       if (item->>'price') !~ '^[0-9]{1,14}([.][0-9]{1,2})?$' or currency_v is null then flag:='price';
       else price_v:=(item->>'price')::numeric; end if;
     end if;
     if flag='new' then
       keys:=array[jsonb_build_array(lower(btrim(title_v)),lower(address_v),op_v)::text];
       if keys && used_keys or exists(select 1 from public.properties p where p.user_id=u
        and lower(btrim(p.title))=lower(title_v) and lower(btrim(p.address))=lower(address_v) and p.operation=op_v) then flag:='duplicate'; end if;
     end if;
   end if;
   if flag='new' then
     used_keys:=used_keys||keys;
     if not p_preview then
       if p_kind='contact' then insert into public.leads(user_id,title,email,phone,stage) values(u,title_v,email_v,phone_v,'Nuevo');
       else insert into public.properties(user_id,title,address,operation,price,currency,status) values(u,title_v,address_v,op_v,price_v,currency_v,'Disponible'); end if;
       n:=n+1; flag:='imported';
     end if;
   end if;
   result:=result||jsonb_build_array(jsonb_build_object('line',index_v,'status',flag));
 end loop;
 return jsonb_build_object('imported',n,'rows',result);
end;
$$;
revoke all on function public.one_crm_import(text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.one_crm_import(text,jsonb,boolean) to authenticated;
commit;
