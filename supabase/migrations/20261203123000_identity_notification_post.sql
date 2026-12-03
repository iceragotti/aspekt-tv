begin;
create function public.identity_notification_post(p_key text,p_at timestamptz)
returns table(id uuid,owner_id uuid,username text,display_name text,body text,published_at timestamptz)
language sql stable security definer set search_path='' as $notification_post$
 select p.id,p.owner_id,i.username,i.display_name,p.body,p.published_at
 from identity_publishing.notification_events() e
 join identity_publishing.posts p on p.id=e.post_id
 join public.identity_profiles i on i.owner_id=p.owner_id
 where e.event_key=p_key and e.event_at=p_at and identity_publishing.post_visible(p.id)
 limit 1
$notification_post$;
revoke all on function public.identity_notification_post(text,timestamptz) from public,anon,authenticated;
grant execute on function public.identity_notification_post(text,timestamptz) to authenticated;
commit;
