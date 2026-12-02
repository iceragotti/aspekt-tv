begin;
create function public.identity_verification_queue()
returns table(id uuid,kind text,state text,created_at timestamptz,username text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from identity_verified.reviewers v where v.user_id=auth.uid() and v.enabled) then
 raise exception 'Access denied' using errcode='42501'; end if;
 return query select r.id,r.kind,r.state,r.created_at,p.username
 from identity_verified.requests r join public.identity_profiles p on p.owner_id=r.owner_id
 where r.owner_id<>auth.uid() and r.state in ('pending','reviewing')
 order by r.created_at,r.id limit 100;
end $$;
revoke all on function public.identity_verification_queue() from public,anon,authenticated;
grant execute on function public.identity_verification_queue() to authenticated;
commit;
