begin;
create table identity_verified.evidence (
 request_id uuid primary key references identity_verified.requests(id) on delete cascade,
 provider text not null check(char_length(provider) between 1 and 80),
 outcome text not null check(outcome in ('passed','failed','inconclusive')),
 checked_at timestamptz not null,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check(expires_at>checked_at)
);
alter table identity_verified.evidence enable row level security;
revoke all on identity_verified.evidence from public,anon,authenticated;
commit;
