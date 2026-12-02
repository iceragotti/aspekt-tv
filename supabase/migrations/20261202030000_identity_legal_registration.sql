-- Review only. Configure the Auth hook explicitly in isolated staging before any signup.
begin;
create schema if not exists identity_security;
revoke all on schema identity_security from public, anon, authenticated;
create table identity_security.registration_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into identity_security.registration_settings default values;
revoke all on identity_security.registration_settings from public, anon, authenticated;
create function public.identity_before_user_created(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
 if not exists(select 1 from identity_security.registration_settings where singleton and enabled)
 or (select count(distinct kind) from public.identity_legal_documents where kind in ('terms','privacy','community') and published_at <= now()) <> 3 then
  return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Registration unavailable'));
 end if;
 return '{}'::jsonb;
end;
$$;
revoke all on function public.identity_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.identity_before_user_created(jsonb) to supabase_auth_admin;
create function public.identity_record_current_legal(p_document_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare expected uuid[];
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 lock table public.identity_legal_documents in share mode;
 select array_agg(id order by id) into expected from (
  select distinct on(kind) id,kind from public.identity_legal_documents
  where kind in ('terms','privacy','community') and published_at <= now()
  order by kind,published_at desc,id desc
 ) d;
 if cardinality(expected) is distinct from 3 or cardinality(p_document_ids) is distinct from 3
 or expected is distinct from (select array_agg(x order by x) from unnest(p_document_ids) x) then
  raise exception 'Current legal versions required' using errcode='22023';
 end if;
 insert into public.identity_legal_receipts(user_id,document_id)
 select auth.uid(),unnest(expected) on conflict do nothing;
end;
$$;
revoke all on function public.identity_record_current_legal(uuid[]) from public, anon, authenticated;
grant execute on function public.identity_record_current_legal(uuid[]) to authenticated;
commit;
