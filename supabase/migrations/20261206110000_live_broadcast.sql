begin;

create table public.live_producers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.live_producers enable row level security;
revoke all on public.live_producers from public, anon, authenticated;
grant select on public.live_producers to authenticated;
create policy live_producers_read_self on public.live_producers
  for select to authenticated using (user_id = (select auth.uid()));

create table public.live_broadcast (
  id integer primary key default 1 check (id = 1),
  title text not null default '' check (char_length(title) <= 120),
  playback_id text not null default '' check (playback_id = '' or playback_id ~ '^[A-Za-z0-9]{1,128}$'),
  active boolean not null default false,
  revision integer not null default 0,
  check (not active or (length(btrim(title)) > 0 and playback_id <> ''))
);
insert into public.live_broadcast default values;
alter table public.live_broadcast enable row level security;
revoke all on public.live_broadcast from public, anon, authenticated;
grant select on public.live_broadcast to anon, authenticated;
create policy live_broadcast_read_live on public.live_broadcast
  for select to anon, authenticated using (active);
create policy live_broadcast_read_draft on public.live_broadcast
  for select to authenticated using (
    exists (select 1 from public.live_producers where user_id = (select auth.uid()))
  );

create function public.update_live_broadcast(
  action text, expected_revision integer, new_title text default null, new_playback_id text default null
) returns public.live_broadcast
language plpgsql
security definer
set search_path = ''
as $$
declare
  broadcast public.live_broadcast;
begin
  if not exists (select 1 from public.live_producers where user_id = auth.uid()) then
    raise exception 'Live production access required' using errcode = '42501';
  end if;
  if action is null or action not in ('save', 'publish', 'end') then
    raise exception 'Invalid live broadcast action' using errcode = '22023';
  end if;
  if action <> 'end' and (
    new_title is null or char_length(btrim(new_title)) not between 1 and 120
    or new_playback_id is null or new_playback_id !~ '^[A-Za-z0-9]{1,128}$'
  ) then
    raise exception 'Title and Mux playback ID required' using errcode = '22023';
  end if;

  update public.live_broadcast
  set title = case when action = 'end' then title else btrim(new_title) end,
      playback_id = case when action = 'end' then playback_id else new_playback_id end,
      active = (action = 'publish'),
      revision = revision + 1
  where id = 1 and revision = expected_revision
    and ((action = 'end' and active) or (action <> 'end' and not active))
  returning * into broadcast;

  if not found then
    raise exception 'Live broadcast changed since it was loaded' using errcode = 'PT409';
  end if;
  return broadcast;
end;
$$;
revoke all on function public.update_live_broadcast(text, integer, text, text) from public, anon, authenticated;
grant execute on function public.update_live_broadcast(text, integer, text, text) to authenticated;
notify pgrst, 'reload schema';

commit;
