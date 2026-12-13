-- Additive negotiation and completion records. Does not update the existing listing or collect money.
create table public.commercial_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  deal_id uuid not null,
  offer_group uuid not null default gen_random_uuid(),
  previous_id uuid,
  version int not null default 1 check (version between 1 and 999),
  direction text not null check (direction in ('buyer','seller')),
  buyer_id uuid,
  buyer_name text not null check (char_length(buyer_name) between 1 and 180),
  currency text not null check (currency in ('PYG','USD','EUR')),
  amount_minor bigint not null check (amount_minor between 1 and 99999999999999),
  payment_method text not null check (payment_method in ('cash','finance','mixed','other')),
  terms text not null default '' check (char_length(terms) <= 4000),
  expires_at timestamptz not null,
  status text not null default 'open' check (status in ('open','accepted','rejected','withdrawn','superseded')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (deal_id,user_id) references public.commercial_deals(id,user_id) on delete restrict,
  unique (id,deal_id,user_id),
  foreign key (previous_id,deal_id,user_id) references public.commercial_offers(id,deal_id,user_id),
  unique (offer_group,version),
  check ((version=1 and previous_id is null) or (version>1 and previous_id is not null))
);
create index commercial_offers_deal_owner on public.commercial_offers (deal_id,user_id,created_at desc);
create unique index commercial_offers_one_accepted_per_deal on public.commercial_offers(deal_id) where status='accepted';

create table public.commercial_close_case (
  user_id uuid not null default auth.uid() references auth.users(id),
  deal_id uuid primary key,
  accepted_offer_id uuid,
  reserved_on date,
  reservation_evidence text,
  closed_on date,
  closing_evidence text,
  handed_over_on date,
  handover_notes text,
  aftercare_on date,
  aftercare_notes text,
  currency text not null check (currency in ('PYG','USD','EUR')),
  fee_minor bigint check (fee_minor between 0 and 99999999999999),
  fee_notes text,
  updated_at timestamptz not null default now(),
  foreign key (deal_id,user_id) references public.commercial_deals(id,user_id) on delete restrict,
  foreign key (accepted_offer_id,deal_id,user_id) references public.commercial_offers(id,deal_id,user_id),
  unique (deal_id,user_id,currency),
  check (reserved_on is null or accepted_offer_id is not null),
  check (closed_on is null or accepted_offer_id is not null),
  check (reserved_on is null or closed_on is null or closed_on>=reserved_on),
  check (handed_over_on is null or (closed_on is not null and handed_over_on>=closed_on)),
  check (aftercare_on is null or (closed_on is not null and aftercare_on>=closed_on)),
  check (coalesce(char_length(reservation_evidence),0)<=2000 and coalesce(char_length(closing_evidence),0)<=2000 and coalesce(char_length(handover_notes),0)<=2000 and coalesce(char_length(aftercare_notes),0)<=2000 and coalesce(char_length(fee_notes),0)<=2000)
);

create table public.commercial_close_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  deal_id uuid not null,
  title text not null check (char_length(title) between 1 and 160),
  required boolean not null default true,
  status text not null default 'pending' check (status in ('pending','requested','received','reviewed','attested','not_applicable')),
  evidence text not null default '' check (char_length(evidence)<=2000),
  signatory text not null default '' check (char_length(signatory)<=180),
  attested_on date,
  created_at timestamptz not null default now(),
  foreign key (deal_id,user_id) references public.commercial_deals(id,user_id) on delete restrict,
  check (status <> 'attested' or (attested_on is not null and char_length(btrim(evidence))>0 and char_length(btrim(signatory))>0))
);
create index commercial_close_documents_deal_owner on public.commercial_close_documents(deal_id,user_id,created_at);

create table public.commercial_fee_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  deal_id uuid not null,
  currency text not null,
  amount_minor bigint not null check (amount_minor between 1 and 99999999999999),
  received_on date not null,
  reference text not null check (char_length(reference) between 1 and 180),
  created_at timestamptz not null default now(),
  foreign key (deal_id,user_id,currency) references public.commercial_close_case(deal_id,user_id,currency) on delete restrict,
  unique (deal_id,reference)
);
create index commercial_fee_payments_deal_owner on public.commercial_fee_payments(deal_id,user_id,received_on);

create table public.commercial_close_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  deal_id uuid not null,
  kind text not null,
  target_id uuid,
  detail text not null default '',
  created_at timestamptz not null default now(),
  foreign key (deal_id,user_id) references public.commercial_deals(id,user_id) on delete restrict
);
create index commercial_close_events_deal_owner on public.commercial_close_events(deal_id,user_id,created_at desc);

alter table public.commercial_offers enable row level security;
alter table public.commercial_close_case enable row level security;
alter table public.commercial_close_documents enable row level security;
alter table public.commercial_fee_payments enable row level security;
alter table public.commercial_close_events enable row level security;
revoke all on public.commercial_offers,public.commercial_close_case,public.commercial_close_documents,public.commercial_fee_payments,public.commercial_close_events from public,anon,authenticated;
grant select on public.commercial_offers,public.commercial_close_case,public.commercial_close_documents,public.commercial_fee_payments,public.commercial_close_events to authenticated;
-- Defense in depth: each RPC below checks auth.uid and parent row membership in addition to the composite FK.
create policy closing_owner on public.commercial_offers for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy closing_owner on public.commercial_close_case for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy closing_owner on public.commercial_close_documents for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy closing_owner on public.commercial_fee_payments for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy closing_owner on public.commercial_close_events for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

-- Definer implementations are deliberately outside the API-exposed public schema.
create schema if not exists commercial_private;
revoke all on schema commercial_private from public,anon;
grant usage on schema commercial_private to authenticated;

-- Only the definer RPCs write these private records. Every RPC checks ownership before any lookup or mutation.
-- Clients receive narrowly scoped EXECUTE grants, never direct mutation privileges.
create function commercial_private.commercial_record_offer(
  p_deal uuid,p_buyer uuid,p_previous uuid,p_direction text,p_currency text,
  p_amount_minor bigint,p_payment text,p_terms text,p_expires timestamptz
) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); v public.commercial_offers; n text; new_id uuid; group_id uuid; rev int:=1;
begin
  if u is null then raise exception 'Inicia sesión'; end if;
  perform 1 from public.commercial_deals where id=p_deal and user_id=u for update;
  if not found then raise exception 'Operación no disponible'; end if;
  if exists(select 1 from public.commercial_offers where deal_id=p_deal and status='accepted') then
    raise exception 'Ya existe una oferta aceptada. Registra el cierre o retira la aceptación primero';
  end if;
  if p_expires is null or p_expires<=now() then raise exception 'El vencimiento debe ser futuro'; end if;
  if p_previous is not null then
    select * into v from public.commercial_offers where id=p_previous and deal_id=p_deal and user_id=u;
    if not found or v.status<>'open' then raise exception 'Solo se versiona la última oferta abierta'; end if;
    if p_buyer is distinct from v.buyer_id then raise exception 'La contraoferta mantiene el mismo comprador'; end if;
    n:=v.buyer_name; group_id:=v.offer_group; rev:=v.version+1;
    update public.commercial_offers set status='superseded',decided_at=now() where id=v.id;
  else
    select left(btrim(title),180) into n from public.leads where id=p_buyer and user_id=u;
    if n is null or n='' then raise exception 'Elige un comprador de tus contactos'; end if;
    group_id:=gen_random_uuid();
  end if;
  insert into public.commercial_offers(user_id,deal_id,offer_group,previous_id,version,direction,buyer_id,buyer_name,currency,amount_minor,payment_method,terms,expires_at)
  values(u,p_deal,group_id,p_previous,rev,p_direction,p_buyer,n,p_currency,p_amount_minor,p_payment,coalesce(p_terms,''),p_expires) returning id into new_id;
  insert into public.commercial_close_events(user_id,deal_id,kind,target_id) values(u,p_deal,case when p_previous is null then 'offer_recorded' else 'counteroffer_recorded' end,new_id);
  return new_id;
end $$;

create function commercial_private.commercial_decide_offer(p_deal uuid,p_offer uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v public.commercial_offers;
begin
  if u is null then raise exception 'Inicia sesión'; end if;
  perform 1 from public.commercial_deals where id=p_deal and user_id=u for update;
  if not found then raise exception 'Operación no disponible'; end if;
  select * into v from public.commercial_offers where id=p_offer and deal_id=p_deal and user_id=u;
  if not found then raise exception 'Oferta no disponible'; end if;
  if p_status not in ('accepted','rejected','withdrawn') or p_status is null then raise exception 'Decisión no válida'; end if;
  if v.status='accepted' and p_status='withdrawn' then
    if exists(select 1 from public.commercial_close_case where deal_id=p_deal and user_id=u and (reserved_on is not null or closed_on is not null)) then
      raise exception 'La aceptación está vinculada a una reserva o cierre registrado';
    end if;
  elsif v.status<>'open' then raise exception 'La oferta ya no está abierta';
  end if;
  if p_status='accepted' then
    if v.expires_at<=now() then raise exception 'La oferta está vencida'; end if;
    if exists(select 1 from public.commercial_offers where deal_id=p_deal and status='accepted') then raise exception 'Ya hay una oferta aceptada'; end if;
  end if;
  update public.commercial_offers set status=p_status,decided_at=now() where id=p_offer;
  insert into public.commercial_close_events(user_id,deal_id,kind,target_id) values(u,p_deal,'offer_'||p_status,p_offer);
end $$;

create function commercial_private.commercial_record_close(
  p_deal uuid,p_action text,p_date date,p_evidence text,p_currency text,p_amount_minor bigint
) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c public.commercial_close_case; v public.commercial_offers; cur text; collected numeric;
begin
  if u is null then raise exception 'Inicia sesión'; end if;
  select currency into cur from public.commercial_deals where id=p_deal and user_id=u for update;
  if not found then raise exception 'Operación no disponible'; end if;
  if nullif(btrim(coalesce(p_evidence,'')),'') is null then raise exception 'Indica la referencia o evidencia'; end if;
  if p_action not in ('reserve','close','handover','aftercare','fee') or p_action is null then raise exception 'Acción desconocida'; end if;
  if p_action<>'fee' and (p_date is null or (p_action<>'aftercare' and p_date>current_date)) then raise exception 'Indica una fecha válida de realización'; end if;
  select * into v from public.commercial_offers where deal_id=p_deal and user_id=u and status='accepted';
  insert into public.commercial_close_case(user_id,deal_id,currency) values(u,p_deal,case when p_action='fee' then p_currency else coalesce(v.currency,cur) end) on conflict (deal_id) do nothing;
  select * into c from public.commercial_close_case where deal_id=p_deal and user_id=u;
  if p_action='fee' then
    if p_currency is null or p_currency not in ('PYG','USD','EUR') or p_amount_minor is null or p_amount_minor<0 then raise exception 'Revisa honorarios y moneda'; end if;
    select coalesce(sum(amount_minor),0) into collected from public.commercial_fee_payments where deal_id=p_deal and user_id=u;
    if collected>0 and c.currency<>p_currency then raise exception 'No cambies la moneda con cobros ya registrados'; end if;
    if p_amount_minor<collected then raise exception 'El honorario no puede quedar por debajo de lo cobrado'; end if;
    update public.commercial_close_case set currency=p_currency,fee_minor=p_amount_minor,fee_notes=p_evidence,updated_at=now() where deal_id=p_deal;
  elsif p_action in ('reserve','close') then
    if v.id is null then raise exception 'Registra primero la aceptación de una oferta'; end if;
    if c.closed_on is not null or (p_action='reserve' and c.reserved_on is not null) then raise exception 'Este hito ya está registrado'; end if;
    if p_action='reserve' then
      update public.commercial_close_case set accepted_offer_id=v.id,reserved_on=p_date,reservation_evidence=p_evidence,updated_at=now() where deal_id=p_deal;
    else
      if exists(select 1 from public.commercial_close_documents where deal_id=p_deal and user_id=u and required and status not in ('reviewed','attested')) then raise exception 'Revisa o registra la firma de todos los documentos obligatorios'; end if;
      update public.commercial_close_case set accepted_offer_id=v.id,closed_on=p_date,closing_evidence=p_evidence,updated_at=now() where deal_id=p_deal;
    end if;
  elsif p_action='handover' then
    if c.closed_on is null or c.handed_over_on is not null then raise exception 'Registra un cierre pendiente de entrega'; end if;
    update public.commercial_close_case set handed_over_on=p_date,handover_notes=p_evidence,updated_at=now() where deal_id=p_deal;
  elsif p_action='aftercare' then
    if c.closed_on is null then raise exception 'Registra primero el cierre'; end if;
    update public.commercial_close_case set aftercare_on=p_date,aftercare_notes=p_evidence,updated_at=now() where deal_id=p_deal;
  end if;
  insert into public.commercial_close_events(user_id,deal_id,kind,detail) values(u,p_deal,p_action,p_evidence);
end $$;

create function commercial_private.commercial_record_close_document(p_deal uuid,p_id uuid,p_title text,p_required boolean,p_status text,p_evidence text,p_signatory text,p_attested_on date)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v uuid;
begin
  if u is null then raise exception 'Inicia sesión'; end if;
  perform 1 from public.commercial_deals where id=p_deal and user_id=u for update;
  if not found then raise exception 'Operación no disponible'; end if;
  if p_status='attested' and (p_attested_on is null or p_attested_on>current_date) then raise exception 'Indica la fecha de firma ya realizada'; end if;
  if p_status='reviewed' and btrim(coalesce(p_evidence,''))='' then raise exception 'Registra la referencia revisada'; end if;
  if p_id is null then
    insert into public.commercial_close_documents(user_id,deal_id,title,required,status,evidence,signatory,attested_on)
    values(u,p_deal,btrim(p_title),p_required,p_status,coalesce(p_evidence,''),case when p_status='attested' then coalesce(p_signatory,'') else '' end,case when p_status='attested' then p_attested_on end) returning id into v;
  else
    update public.commercial_close_documents set title=btrim(p_title),required=p_required,status=p_status,evidence=coalesce(p_evidence,''),
      signatory=case when p_status='attested' then coalesce(p_signatory,'') else '' end,attested_on=case when p_status='attested' then p_attested_on end
    where id=p_id and deal_id=p_deal and user_id=u returning id into v;
    if v is null then raise exception 'Documento no disponible'; end if;
  end if;
  insert into public.commercial_close_events(user_id,deal_id,kind,target_id,detail) values(u,p_deal,'document_'||p_status,v,btrim(p_title));
  return v;
end $$;

create function commercial_private.commercial_record_fee_payment(p_deal uuid,p_amount_minor bigint,p_received_on date,p_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c public.commercial_close_case; total numeric; v uuid;
begin
  if u is null then raise exception 'Inicia sesión'; end if;
  perform 1 from public.commercial_deals where id=p_deal and user_id=u for update;
  if not found then raise exception 'Operación no disponible'; end if;
  select * into c from public.commercial_close_case where deal_id=p_deal and user_id=u;
  if c.fee_minor is null then raise exception 'Configura los honorarios antes de registrar cobros'; end if;
  if p_received_on is null or p_received_on>current_date then raise exception 'Indica una fecha de cobro realizada'; end if;
  if p_amount_minor is null or p_amount_minor<=0 or btrim(coalesce(p_reference,''))='' then raise exception 'Indica importe positivo y referencia'; end if;
  select coalesce(sum(amount_minor),0) into total from public.commercial_fee_payments where deal_id=p_deal and user_id=u;
  if total+p_amount_minor>c.fee_minor then raise exception 'El cobro supera el saldo pendiente'; end if;
  insert into public.commercial_fee_payments(user_id,deal_id,currency,amount_minor,received_on,reference)
  values(u,p_deal,c.currency,p_amount_minor,p_received_on,btrim(p_reference)) returning id into v;
  insert into public.commercial_close_events(user_id,deal_id,kind,target_id) values(u,p_deal,'fee_received',v);
  return v;
end $$;

revoke insert,update on public.commercial_offers,public.commercial_close_case,public.commercial_close_documents from authenticated;
revoke insert on public.commercial_fee_payments,public.commercial_close_events from authenticated;
-- PostgREST sees only invoker wrappers. Identical argument names and types preserve the client contract.
create function public.commercial_record_offer(
  p_deal uuid,p_buyer uuid,p_previous uuid,p_direction text,p_currency text,
  p_amount_minor bigint,p_payment text,p_terms text,p_expires timestamptz
) returns uuid language sql security invoker set search_path='' as $$
  select commercial_private.commercial_record_offer($1,$2,$3,$4,$5,$6,$7,$8,$9)
$$;
create function public.commercial_decide_offer(p_deal uuid,p_offer uuid,p_status text)
returns void language sql security invoker set search_path='' as $$
  select commercial_private.commercial_decide_offer($1,$2,$3)
$$;
create function public.commercial_record_close(
  p_deal uuid,p_action text,p_date date,p_evidence text,p_currency text,p_amount_minor bigint
) returns void language sql security invoker set search_path='' as $$
  select commercial_private.commercial_record_close($1,$2,$3,$4,$5,$6)
$$;
create function public.commercial_record_close_document(p_deal uuid,p_id uuid,p_title text,p_required boolean,p_status text,p_evidence text,p_signatory text,p_attested_on date)
returns uuid language sql security invoker set search_path='' as $$
  select commercial_private.commercial_record_close_document($1,$2,$3,$4,$5,$6,$7,$8)
$$;
create function public.commercial_record_fee_payment(p_deal uuid,p_amount_minor bigint,p_received_on date,p_reference text)
returns uuid language sql security invoker set search_path='' as $$
  select commercial_private.commercial_record_fee_payment($1,$2,$3,$4)
$$;

revoke execute on function commercial_private.commercial_record_offer(uuid,uuid,uuid,text,text,bigint,text,text,timestamptz), commercial_private.commercial_decide_offer(uuid,uuid,text), commercial_private.commercial_record_close(uuid,text,date,text,text,bigint), commercial_private.commercial_record_close_document(uuid,uuid,text,boolean,text,text,text,date), commercial_private.commercial_record_fee_payment(uuid,bigint,date,text), public.commercial_record_offer(uuid,uuid,uuid,text,text,bigint,text,text,timestamptz), public.commercial_decide_offer(uuid,uuid,text), public.commercial_record_close(uuid,text,date,text,text,bigint), public.commercial_record_close_document(uuid,uuid,text,boolean,text,text,text,date), public.commercial_record_fee_payment(uuid,bigint,date,text) from public,anon,authenticated;
grant execute on function commercial_private.commercial_record_offer(uuid,uuid,uuid,text,text,bigint,text,text,timestamptz), commercial_private.commercial_decide_offer(uuid,uuid,text), commercial_private.commercial_record_close(uuid,text,date,text,text,bigint), commercial_private.commercial_record_close_document(uuid,uuid,text,boolean,text,text,text,date), commercial_private.commercial_record_fee_payment(uuid,bigint,date,text), public.commercial_record_offer(uuid,uuid,uuid,text,text,bigint,text,text,timestamptz), public.commercial_decide_offer(uuid,uuid,text), public.commercial_record_close(uuid,text,date,text,text,bigint), public.commercial_record_close_document(uuid,uuid,text,boolean,text,text,text,date), public.commercial_record_fee_payment(uuid,bigint,date,text) to authenticated;
notify pgrst,'reload schema';
