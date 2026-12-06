begin;
insert into public.live_producers (user_id) values ('00000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.update_live_broadcast('publish', 0, 'Live chat test', 'TestId');

set local role anon;
do $$
begin
  begin
    perform public.send_live_chat(1, 'Anonymous');
    raise exception 'Anonymous writer was accepted';
  exception when insufficient_privilege then null;
  end;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.send_live_chat(1, 'First message');
do $$
begin
  begin
    perform public.send_live_chat(1, 'Too fast');
    raise exception 'Rate limit was bypassed';
  exception when sqlstate 'PT429' then null;
  end;
  begin
    perform public.moderate_live_chat(1, (select id from public.read_live_chat(1)), 'delete');
    raise exception 'Ordinary viewer could moderate';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.send_live_chat(1, repeat('x', 301));
    raise exception 'Oversized message was accepted';
  exception when invalid_parameter_value then null;
  end;
end
$$;

set local role anon;
do $$
begin
  if not exists (select 1 from public.read_live_chat(1) where body = 'First message') then
    raise exception 'Guest could not read the public chat';
  end if;
  begin
    perform author_id from public.live_chat_messages;
    raise exception 'Guest could read account identifiers';
  exception when insufficient_privilege then null;
  end;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.moderate_live_chat(1, (select id from public.read_live_chat(1)), 'mute');
select public.moderate_live_chat(1, (select id from public.read_live_chat(1)), 'delete');
do $$
begin
  if exists (select 1 from public.read_live_chat(1)) then
    raise exception 'Deleted message remained public';
  end if;
end
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  begin
    perform public.send_live_chat(1, 'Muted message');
    raise exception 'Muted viewer was accepted';
  exception when sqlstate 'PT403' then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.send_live_chat(1, 'Previous broadcast');
select public.update_live_broadcast('end', 1);
do $$
begin
  if exists (select 1 from public.read_live_chat(1)) then
    raise exception 'Ended broadcast chat remained public';
  end if;
  begin
    perform public.send_live_chat(1, 'Ended broadcast');
    raise exception 'Writing to ended broadcast was accepted';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;
select public.update_live_broadcast('publish', 2, 'Second broadcast', 'TestId');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.send_live_chat(3, 'Next broadcast');
set local role anon;
do $$
begin
  if exists (select 1 from public.read_live_chat(1))
    or (select array_agg(body) from public.read_live_chat(3)) is distinct from array['Next broadcast']
  then
    raise exception 'Broadcasts did not have separate chats';
  end if;
end
$$;

rollback;
