begin;
create schema identity_verified;
revoke all on schema identity_verified from public,anon,authenticated;
create table identity_verified.accounts (
 owner_id uuid primary key references public.identity_profiles(owner_id) on delete cascade,
 kind text not null check(kind in ('person','organization')),
 verified_at timestamptz not null,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check(expires_at>verified_at)
);
alter table identity_verified.accounts enable row level security;
revoke all on identity_verified.accounts from public,anon,authenticated;
create function public.identity_verified_badge(p_owner uuid)
returns text language sql stable security definer set search_path='' as $$
 select v.kind from identity_verified.accounts v
 join public.identity_profiles i on i.owner_id=v.owner_id
 where v.owner_id=p_owner and auth.uid() is not null
 and public.beta_is_onboarded() is true
 and identity_graph.approved(v.owner_id)
 and not identity_graph.blocked(auth.uid(),v.owner_id)
 and (v.owner_id=auth.uid() or i.visibility='beta' or exists(select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=v.owner_id and f.state='accepted'))
 and v.verified_at<=now() and v.expires_at>now() and v.revoked_at is null
$$;
revoke all on function public.identity_verified_badge(uuid) from public,anon,authenticated;
grant execute on function public.identity_verified_badge(uuid) to authenticated;
commit;
