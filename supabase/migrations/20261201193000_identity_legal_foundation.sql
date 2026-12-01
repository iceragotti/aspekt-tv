-- Review-only foundation. Do not apply to hosted databases before approval.
begin;
create table public.identity_legal_documents (
 id uuid primary key default gen_random_uuid(),
 kind text not null check (kind in ('terms','privacy','community','imprint')),
 version text not null check (length(version) between 1 and 80),
 body text not null check (length(trim(body)) > 0),
 published_at timestamptz,
 unique(kind,version)
);
alter table public.identity_legal_documents enable row level security;
revoke all on public.identity_legal_documents from public, anon, authenticated;
grant select on public.identity_legal_documents to anon, authenticated;
create policy identity_legal_read_published on public.identity_legal_documents
 for select to anon, authenticated using (published_at <= now());

create table public.identity_legal_receipts (
 user_id uuid not null references auth.users(id) on delete cascade,
 document_id uuid not null references public.identity_legal_documents(id),
 recorded_at timestamptz not null default now(),
 primary key(user_id,document_id)
);
alter table public.identity_legal_receipts enable row level security;
revoke all on public.identity_legal_receipts from public, anon, authenticated;
grant select on public.identity_legal_receipts to authenticated;
create policy identity_legal_read_own on public.identity_legal_receipts
 for select to authenticated using (user_id = (select auth.uid()));

-- Terms/community acceptance and privacy acknowledgement are distinct
-- document kinds; this is not consent to optional data processing.
create function public.identity_record_legal_receipt(p_document_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if not exists (
  select 1 from public.identity_legal_documents d
  where d.id=p_document_id and d.kind in ('terms','privacy','community')
    and d.published_at <= now()
    and not exists (
      select 1 from public.identity_legal_documents newer
      where newer.kind=d.kind and newer.published_at <= now()
        and (newer.published_at,newer.id) > (d.published_at,d.id)
    )
 ) then raise exception 'Current published document required' using errcode='22023'; end if;
 insert into public.identity_legal_receipts(user_id,document_id)
 values(uid,p_document_id) on conflict do nothing;
end;
$$;
revoke all on function public.identity_record_legal_receipt(uuid) from public, anon, authenticated;
grant execute on function public.identity_record_legal_receipt(uuid) to authenticated;

-- Published text must not be silently rewritten or removed.
create function public.identity_preserve_published_legal()
returns trigger language plpgsql set search_path = ''
as $$
begin
 if old.published_at is not null then
  raise exception 'Published legal documents are immutable; create a new version';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;
create trigger identity_preserve_published_legal
 before update or delete on public.identity_legal_documents
 for each row execute function public.identity_preserve_published_legal();
-- No documents seeded: legal review and operator details are required.
-- No signup settings, beta membership or existing access policies changed.
commit;
