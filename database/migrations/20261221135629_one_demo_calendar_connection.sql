begin;
create table public.one_demo_calendar_connection (
 id text primary key check (id='commercial'),
 encrypted_refresh text not null,
 updated_at timestamptz not null default now()
);
alter table public.one_demo_calendar_connection enable row level security;
revoke all on public.one_demo_calendar_connection from public,anon,authenticated;
grant select,insert,update on public.one_demo_calendar_connection to service_role;
notify pgrst,'reload schema';
commit;