begin;
create table identity_publishing.notification_preferences (
 user_id uuid primary key references public.identity_profiles(owner_id) on delete cascade,
 reactions boolean not null default true,
 discussions boolean not null default true,
 community boolean not null default true
);
alter table identity_publishing.notification_preferences enable row level security;
revoke all on identity_publishing.notification_preferences from public,anon,authenticated;
create function public.identity_notification_preferences() returns table(reactions boolean,discussions boolean,community boolean)
language sql stable security definer set search_path='' as $prefs$
 select coalesce(p.reactions,true),coalesce(p.discussions,true),coalesce(p.community,true)
 from public.identity_profiles i left join identity_publishing.notification_preferences p on p.user_id=i.owner_id
 where i.owner_id=auth.uid() and public.beta_is_onboarded()
$prefs$;
create function public.identity_notification_preferences_set(p_reactions boolean,p_discussions boolean,p_community boolean) returns void
language plpgsql security definer set search_path='' as $prefs$
begin
 if auth.uid() is null or public.beta_is_onboarded() is not true then raise exception 'Action unavailable' using errcode='42501'; end if;
 insert into identity_publishing.notification_preferences(user_id,reactions,discussions,community)
 values(auth.uid(),p_reactions,p_discussions,p_community)
 on conflict(user_id) do update set reactions=excluded.reactions,discussions=excluded.discussions,community=excluded.community;
end $prefs$;
alter function identity_publishing.notification_events() rename to notification_events_unfiltered;
create function identity_publishing.notification_events()
returns table(event_key text,event_at timestamptz,kind text,post_id uuid,actor_id uuid)
language sql stable security definer set search_path='' as $prefs$
 select e.* from identity_publishing.notification_events_unfiltered() e
 cross join public.identity_notification_preferences() p
 where case when e.kind in ('like','repost') then p.reactions
 when e.kind in ('comment','reply') then p.discussions
 when e.kind in ('follow','follow_request') then p.community else false end
$prefs$;
revoke all on function identity_publishing.notification_events(),identity_publishing.notification_events_unfiltered(),public.identity_notification_preferences(),public.identity_notification_preferences_set(boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.identity_notification_preferences(),public.identity_notification_preferences_set(boolean,boolean,boolean) to authenticated;
commit;
