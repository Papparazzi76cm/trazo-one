-- Activate ONLY in Authentication > Hooks > Custom Access Token after checking no existing hook.
-- Store actual access grants here, not in client-editable user metadata.
begin;
create schema if not exists one_access;
revoke all on schema one_access from public;
create table if not exists one_access.trials (
 user_id uuid primary key references auth.users(id) on delete cascade,
 expires_at timestamptz not null
);
revoke all on table one_access.trials from public, anon, authenticated;
grant usage on schema one_access to supabase_auth_admin;
grant select on one_access.trials to supabase_auth_admin;

create or replace function public.one_trial_access_token(event jsonb)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
 cutoff bigint;
 current_epoch bigint := floor(extract(epoch from statement_timestamp()))::bigint;
 normal_expiry bigint;
begin
 select floor(extract(epoch from t.expires_at))::bigint into cutoff
 from one_access.trials t where t.user_id=(event->>'user_id')::uuid;
 if not found then return jsonb_build_object('claims',event->'claims'); end if;
 if cutoff <= current_epoch then
   return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Tu prueba de ONE ha terminado.'));
 end if;
 normal_expiry := (event->'claims'->>'exp')::bigint;
 return jsonb_build_object('claims',jsonb_set(event->'claims','{exp}',to_jsonb(least(cutoff,normal_expiry))));
end;
$$;
revoke execute on function public.one_trial_access_token(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.one_trial_access_token(jsonb) to supabase_auth_admin;
commit;
