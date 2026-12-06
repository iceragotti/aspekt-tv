begin;

create table public.live_chat_messages (
  id uuid primary key default gen_random_uuid(),
  broadcast_revision integer not null check (broadcast_revision > 0),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text check (body is null or char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default clock_timestamp()
);
create index live_chat_recent on public.live_chat_messages (broadcast_revision, created_at desc, id desc)
  where body is not null;
create index live_chat_author_recent on public.live_chat_messages (author_id, broadcast_revision, created_at desc);

create table public.live_chat_mutes (
  broadcast_revision integer not null check (broadcast_revision > 0),
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (broadcast_revision, user_id)
);
alter table public.live_chat_messages enable row level security;
alter table public.live_chat_mutes enable row level security;
revoke all on public.live_chat_messages, public.live_chat_mutes from public, anon, authenticated;

create function public.read_live_chat(send_revision integer)
returns table (id uuid, author_label text, body text)
language sql stable
security definer
set search_path = ''
as $$
  select message.id,
    'Zuschauer ' || upper(left(md5(message.author_id::text || ':' || message.broadcast_revision::text), 8)),
    message.body
  from public.live_chat_messages message
  join public.live_broadcast broadcast
    on broadcast.id = 1 and broadcast.active and broadcast.revision = message.broadcast_revision
  where message.broadcast_revision = send_revision and message.body is not null
  order by message.created_at desc, message.id desc
  limit 40
$$;

create function public.send_live_chat(send_revision integer, message_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if message_text is null or char_length(btrim(message_text)) not between 1 and 300
    or message_text !~ '[^[:space:]]' then
    raise exception 'Invalid message' using errcode = '22023';
  end if;

  perform 1 from public.live_broadcast where id = 1 and active and revision = send_revision for share;
  if not found then
    raise exception 'Broadcast is no longer live' using errcode = 'PT409';
  end if;

  perform pg_advisory_xact_lock(hashtext('live_chat'), hashtext(viewer::text));
  if exists (select 1 from public.live_chat_mutes where broadcast_revision = send_revision and user_id = viewer) then
    raise exception 'Viewer is muted' using errcode = 'PT403';
  end if;
  if exists (
    select 1 from public.live_chat_messages
    where broadcast_revision = send_revision and author_id = viewer
      and created_at > clock_timestamp() - interval '2 seconds'
  ) then
    raise exception 'Sending too quickly' using errcode = 'PT429';
  end if;

  insert into public.live_chat_messages (broadcast_revision, author_id, body)
  values (send_revision, viewer, btrim(message_text));
end
$$;

create function public.moderate_live_chat(send_revision integer, message_id uuid, action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer uuid;
begin
  if not exists (select 1 from public.live_producers where user_id = auth.uid()) then
    raise exception 'Live production access required' using errcode = '42501';
  end if;
  if action is null or action not in ('delete', 'mute') then
    raise exception 'Invalid moderation action' using errcode = '22023';
  end if;

  perform 1 from public.live_broadcast where id = 1 and active and revision = send_revision for share;
  if not found then
    raise exception 'Broadcast is no longer live' using errcode = 'PT409';
  end if;

  select author_id into viewer from public.live_chat_messages where id = message_id and broadcast_revision = send_revision;
  if not found then
    raise exception 'Message is outside this broadcast' using errcode = 'PT409';
  end if;

  if action = 'mute' then
    perform pg_advisory_xact_lock(hashtext('live_chat'), hashtext(viewer::text));
    insert into public.live_chat_mutes (broadcast_revision, user_id)
    values (send_revision, viewer) on conflict do nothing;
  else
    update public.live_chat_messages set body = null where id = message_id;
  end if;
end
$$;

revoke all on function public.read_live_chat(integer) from public, anon, authenticated;
revoke all on function public.send_live_chat(integer, text) from public, anon, authenticated;
revoke all on function public.moderate_live_chat(integer, uuid, text) from public, anon, authenticated;
grant execute on function public.read_live_chat(integer) to anon, authenticated;
grant execute on function public.send_live_chat(integer, text) to authenticated;
grant execute on function public.moderate_live_chat(integer, uuid, text) to authenticated;
notify pgrst, 'reload schema';

commit;
