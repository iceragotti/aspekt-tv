begin;
create table identity_verified.requests (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 kind text not null check(kind in ('person','organization')),
 state text not null default 'pending' check(state in ('pending','reviewing','approved','declined','withdrawn')),
 created_at timestamptz not null default now()
);
create unique index verification_one_open on identity_verified.requests(owner_id) where state in ('pending','reviewing');
alter table identity_verified.requests enable row level security;
revoke all on identity_verified.requests from public,anon,authenticated;
create function public.identity_verification_apply(p_kind text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if auth.uid() is null or public.beta_is_onboarded() is distinct from true then raise exception 'Access denied' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('person','organization') then raise exception 'Invalid category' using errcode='22023'; end if;
 insert into identity_verified.requests(owner_id,kind) values(auth.uid(),p_kind) returning id into v_id;
 return v_id;
end $$;
create function public.identity_verification_requests()
returns table(id uuid,kind text,state text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.kind,r.state,r.created_at from identity_verified.requests r
 where r.owner_id=auth.uid() order by r.created_at desc,r.id desc limit 30
$$;
create function public.identity_verification_withdraw(p_id uuid) returns void
language sql security definer set search_path='' as $$
 update identity_verified.requests set state='withdrawn' where id=p_id and owner_id=auth.uid() and state in ('pending','reviewing')
$$;
revoke all on function public.identity_verification_apply(text),public.identity_verification_requests(),public.identity_verification_withdraw(uuid) from public,anon,authenticated;
grant execute on function public.identity_verification_apply(text),public.identity_verification_requests(),public.identity_verification_withdraw(uuid) to authenticated;
commit;
