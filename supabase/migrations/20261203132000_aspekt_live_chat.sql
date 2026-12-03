begin;
create table public.aspekt_live_messages (
 id bigint generated always as identity primary key,
 author_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 author_name text not null,
 body text not null check (char_length(body) <= 500),
 created_at timestamptz not null default now(),
 check (body = '' or body ~ '[^[:space:]]')
);
create index aspekt_live_messages_author_recent on public.aspekt_live_messages(author_id, created_at desc);
alter table public.aspekt_live_messages enable row level security;
revoke all on public.aspekt_live_messages from public, anon, authenticated;
grant select on public.aspekt_live_messages to authenticated;

create function public.aspekt_live_message_visible(p_author uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.beta_is_onboarded()
 and identity_graph.approved(p_author) and not identity_graph.blocked(auth.uid(),p_author)
$$;
revoke all on function public.aspekt_live_message_visible(uuid) from public, anon, authenticated;
grant execute on function public.aspekt_live_message_visible(uuid) to authenticated;
create policy live_message_read on public.aspekt_live_messages for select to authenticated
 using (public.aspekt_live_message_visible(author_id));

create function public.aspekt_live_chat_send(p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); name text;
begin
 if me is null or public.beta_is_onboarded() is not true then
  raise exception 'Action unavailable' using errcode='42501';
 end if;
 select i.display_name into name from public.identity_profiles i where i.owner_id=me;
 if not found then raise exception 'Profile required' using errcode='42501'; end if;
 if p_body is null or p_body !~ '[^[:space:]]' or char_length(p_body)>500 then
  raise exception 'Invalid message' using errcode='22023';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aspekt-live:'||me::text,0));
 if exists(select 1 from public.aspekt_live_messages where author_id=me and created_at > clock_timestamp()-interval '2 seconds') then
  raise exception 'Please wait' using errcode='P0001';
 end if;
 insert into public.aspekt_live_messages(author_id,author_name,body,created_at)
 values (me,name,btrim(p_body),clock_timestamp());
end
$$;

create function public.aspekt_live_chat_remove(p_id bigint) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.beta_is_onboarded() is not true or public.trust_is_staff() is not true then
  raise exception 'Action unavailable' using errcode='42501';
 end if;
 -- An update with an empty body invalidates connected clients without exposing
 -- the old message or relying on unfiltered Realtime DELETE delivery.
 update public.aspekt_live_messages set body='' where id=p_id and body<>'';
end
$$;
revoke all on function public.aspekt_live_chat_send(text), public.aspekt_live_chat_remove(bigint) from public, anon, authenticated;
grant execute on function public.aspekt_live_chat_send(text), public.aspekt_live_chat_remove(bigint) to authenticated;

do $live$
begin
 if exists (select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.aspekt_live_messages;
 end if;
end
$live$;
commit;
