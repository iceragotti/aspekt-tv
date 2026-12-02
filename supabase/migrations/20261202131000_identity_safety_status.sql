begin;
create function public.identity_safety_status()
returns table(age_verified boolean,restricted_content_enabled boolean)
language sql stable security definer set search_path='' as $$
 select exists(select 1 from identity_age.assurance a
 where a.user_id=auth.uid() and a.verified_at<=now()
 and a.expires_at>now() and a.revoked_at is null),
 public.identity_age_access()
 where auth.uid() is not null and public.beta_is_onboarded() is true
$$;
revoke all on function public.identity_safety_status() from public,anon,authenticated;
grant execute on function public.identity_safety_status() to authenticated;
commit;
