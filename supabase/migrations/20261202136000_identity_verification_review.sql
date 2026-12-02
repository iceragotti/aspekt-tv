begin;
create table identity_verified.reviewers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false
);
create table identity_verified.review_events (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references identity_verified.requests(id) on delete cascade,
 reviewer_id uuid references auth.users(id) on delete set null,
 decision text not null check(decision in ('reviewing','declined')),
 reason_code text not null check(reason_code in ('review_started','insufficient_evidence','ineligible','identity_mismatch')),
 created_at timestamptz not null default now()
);
alter table identity_verified.reviewers enable row level security;
alter table identity_verified.review_events enable row level security;
revoke all on identity_verified.reviewers,identity_verified.review_events from public,anon,authenticated;
create function public.identity_verification_review(p_id uuid,p_decision text,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from identity_verified.reviewers r where r.user_id=auth.uid() and r.enabled) then
 raise exception 'Access denied' using errcode='42501'; end if;
 if p_decision is null or p_reason is null or not ((p_decision='reviewing' and p_reason='review_started') or (p_decision='declined' and p_reason in ('insufficient_evidence','ineligible','identity_mismatch'))) then
 raise exception 'Invalid decision' using errcode='22023'; end if;
 update identity_verified.requests set state=p_decision where id=p_id and owner_id<>auth.uid() and ((state='pending' and p_decision='reviewing') or (state='reviewing' and p_decision='declined'));
 if not found then raise exception 'Request unavailable' using errcode='42501'; end if;
 insert into identity_verified.review_events(request_id,reviewer_id,decision,reason_code) values(p_id,auth.uid(),p_decision,p_reason);
end $$;
revoke all on function public.identity_verification_review(uuid,text,text) from public,anon,authenticated;
grant execute on function public.identity_verification_review(uuid,text,text) to authenticated;
commit;
