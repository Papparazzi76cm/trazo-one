begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('commercial-evidence','commercial-evidence',false,5242880,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create table public.commercial_evidence (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null,
 deal_id uuid not null,
 path text not null unique,
 file_name text not null check(char_length(file_name) between 1 and 200),
 mime_type text not null check(mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
 label text not null check(char_length(btrim(label)) between 1 and 180),
 created_at timestamptz not null default now(),
 archived_at timestamptz,
 foreign key(deal_id,user_id) references public.commercial_deals(id,user_id) on delete restrict,
 check(path like user_id::text||'/'||deal_id::text||'/%')
);
create index commercial_evidence_scope on public.commercial_evidence(user_id,deal_id,created_at desc);
alter table public.commercial_evidence enable row level security;
revoke all on public.commercial_evidence from public,anon,authenticated;
grant select,insert,update(archived_at) on public.commercial_evidence to authenticated;
create policy commercial_evidence_select on public.commercial_evidence for select to authenticated using ((select auth.uid())=user_id);
create policy commercial_evidence_insert on public.commercial_evidence for insert to authenticated with check ((select auth.uid())=user_id);
create policy commercial_evidence_update on public.commercial_evidence for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy commercial_evidence_objects_read on storage.objects for select to authenticated
using (bucket_id='commercial-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy commercial_evidence_objects_upload on storage.objects for insert to authenticated
with check (bucket_id='commercial-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text and exists (
 select 1 from public.commercial_deals d where d.id::text=(storage.foldername(name))[2] and d.user_id=(select auth.uid()) and d.archived_at is null
));
commit;
