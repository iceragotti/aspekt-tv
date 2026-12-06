begin;

insert into public.live_producers (user_id) values ('00000000-0000-4000-8000-000000000001');

set local role anon;
do $$
begin
  if exists (select 1 from public.live_broadcast) then
    raise exception 'Anonymous reader saw a draft';
  end if;
  begin
    perform public.update_live_broadcast('publish', 0, 'Unauthorized', 'TestId');
    raise exception 'Anonymous caller published';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select 1 from public.live_broadcast) or exists (select 1 from public.live_producers) then
    raise exception 'Non-producer saw private data';
  end if;
  begin
    perform public.update_live_broadcast('publish', 0, 'Unauthorized', 'TestId');
    raise exception 'Non-producer published';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
declare
  result public.live_broadcast;
begin
  if not exists (select 1 from public.live_broadcast where not active and revision = 0) then
    raise exception 'Producer could not load draft';
  end if;
  begin
    update public.live_broadcast set active = true;
    raise exception 'Producer bypassed the state transition function';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.update_live_broadcast('publish', 0, 'Invalid URL', 'https://example.com');
    raise exception 'Invalid playback ID accepted';
  exception when invalid_parameter_value then null;
  end;
  result := public.update_live_broadcast('save', 0, 'Test broadcast', 'TestId');
  if result.active or result.revision <> 1 then
    raise exception 'Draft was not saved correctly';
  end if;
  begin
    perform public.update_live_broadcast('publish', 0, 'Stale broadcast', 'StaleId');
    raise exception 'Stale revision accepted';
  exception when sqlstate 'PT409' then null;
  end;
  result := public.update_live_broadcast('publish', 1, 'Test broadcast', 'TestId');
  if not result.active or result.revision <> 2 then
    raise exception 'Broadcast was not published correctly';
  end if;
end;
$$;

set local role anon;
do $$
begin
  if not exists (select 1 from public.live_broadcast where active and playback_id = 'TestId') then
    raise exception 'Anonymous reader could not see published broadcast';
  end if;
end;
$$;

set local role authenticated;
select public.update_live_broadcast('end', 2);
set local role anon;
do $$
begin
  if exists (select 1 from public.live_broadcast) then
    raise exception 'Ended broadcast remained public';
  end if;
end;
$$;

rollback;
