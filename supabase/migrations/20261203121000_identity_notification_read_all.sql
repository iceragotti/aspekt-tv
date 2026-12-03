begin;
create function public.identity_notification_read_all() returns void
language plpgsql security definer set search_path='' as $read_all$
begin
 if auth.uid() is null or public.beta_is_onboarded() is not true then
  raise exception 'Action unavailable' using errcode='42501';
 end if;
 insert into identity_publishing.notification_reads(recipient_id,event_key,event_at)
 select auth.uid(),e.event_key,e.event_at from identity_publishing.notification_events() e
 on conflict do nothing;
end $read_all$;
revoke all on function public.identity_notification_read_all() from public,anon,authenticated;
grant execute on function public.identity_notification_read_all() to authenticated;
commit;
