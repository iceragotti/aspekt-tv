begin;
alter table identity_graph.follows add column notification_at timestamptz;
create function identity_graph.follow_notification_stamp() returns trigger language plpgsql set search_path='' as $notify$
begin
 if TG_OP='INSERT' then new.notification_at:=clock_timestamp();
 elsif new.state is distinct from old.state then new.notification_at:=clock_timestamp();
 else new.notification_at:=old.notification_at; end if;
 return new;
end $notify$;
revoke all on function identity_graph.follow_notification_stamp() from public,anon,authenticated;
create trigger follow_notification_stamp before insert or update on identity_graph.follows for each row execute function identity_graph.follow_notification_stamp();
create table identity_publishing.notification_reads (
 recipient_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 event_key text not null,
 event_at timestamptz not null,
 read_at timestamptz not null default now(),
 primary key(recipient_id,event_key,event_at)
);
alter table identity_publishing.notification_reads enable row level security;
revoke all on identity_publishing.notification_reads from public,anon,authenticated;
create function identity_publishing.notification_events()
returns table(event_key text,event_at timestamptz,kind text,post_id uuid,actor_id uuid)
language sql stable security definer set search_path='' as $$
 select 'like:'||l.post_id::text||':'||l.user_id::text,l.created_at,'like'::text,l.post_id,l.user_id
 from identity_publishing.likes l join identity_publishing.posts p on p.id=l.post_id
 where p.owner_id=auth.uid() and l.user_id<>auth.uid()
 and identity_publishing.post_visible(p.id) and identity_publishing.repost_original_visible(p.id,l.user_id)
 and identity_graph.approved(l.user_id) and not identity_graph.blocked(auth.uid(),l.user_id)
 union all
 select 'comment:'||c.id::text,c.created_at,case when parent.user_id=auth.uid() then 'reply' else 'comment' end,c.post_id,c.user_id
 from identity_publishing.comments c join identity_publishing.posts p on p.id=c.post_id
 left join identity_publishing.comments parent on parent.id=c.parent_id
 where (p.owner_id=auth.uid() or (parent.user_id=auth.uid() and parent.deleted_at is null))
 and c.user_id<>auth.uid() and c.deleted_at is null
 and identity_publishing.post_visible(p.id) and identity_publishing.repost_original_visible(p.id,c.user_id)
 and identity_graph.approved(c.user_id) and not identity_graph.blocked(auth.uid(),c.user_id)
 and (parent.id is null or (identity_graph.approved(parent.user_id) and not identity_graph.blocked(auth.uid(),parent.user_id)))
 union all
 select 'repost:'||r.post_id::text||':'||r.user_id::text,r.created_at,'repost'::text,r.post_id,r.user_id
 from identity_publishing.reposts r join identity_publishing.posts p on p.id=r.post_id
 join public.identity_profiles i on i.owner_id=r.user_id
 where p.owner_id=auth.uid() and r.user_id<>auth.uid()
 and identity_publishing.post_visible(p.id) and identity_publishing.repost_original_visible(p.id,r.user_id)
 and not identity_graph.blocked(auth.uid(),r.user_id)
 and (i.visibility='beta' or exists(select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=r.user_id and f.state='accepted'))
 union all
 select 'follow:'||f.follower::text||':'||f.state,f.notification_at,case when f.state='pending' then 'follow_request' else 'follow' end,null::uuid,f.follower
 from identity_graph.follows f
 where f.target=auth.uid() and f.notification_at is not null and public.beta_is_onboarded()
 and identity_graph.approved(f.follower) and not identity_graph.blocked(auth.uid(),f.follower)
$$;
revoke all on function identity_publishing.notification_events() from public,anon,authenticated;
create function public.identity_notification_feed(p_before timestamptz default null,p_before_key text default null,p_limit integer default 30)
returns table(event_key text,event_at timestamptz,kind text,post_id uuid,actor_username text,actor_display_name text,is_read boolean)
language sql stable security definer set search_path='' as $$
 select e.event_key,e.event_at,e.kind,e.post_id,i.username,i.display_name,r.read_at is not null
 from identity_publishing.notification_events() e join public.identity_profiles i on i.owner_id=e.actor_id
 left join identity_publishing.notification_reads r on r.recipient_id=auth.uid() and r.event_key=e.event_key and r.event_at=e.event_at
 where ((p_before is null and p_before_key is null) or (e.event_at,e.event_key)<(p_before,p_before_key))
 order by e.event_at desc,e.event_key desc limit greatest(1,least(coalesce(p_limit,30),50))
$$;
create function public.identity_notification_read(p_key text,p_at timestamptz) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.beta_is_onboarded() is not true then raise exception 'Action unavailable' using errcode='42501'; end if;
 insert into identity_publishing.notification_reads(recipient_id,event_key,event_at)
 select auth.uid(),e.event_key,e.event_at from identity_publishing.notification_events() e
 where e.event_key=p_key and e.event_at=p_at on conflict do nothing;
end $$;
create function public.identity_notification_unread() returns bigint
language sql stable security definer set search_path='' as $$
 select count(*) from identity_publishing.notification_events() e
 where not exists(select 1 from identity_publishing.notification_reads r where r.recipient_id=auth.uid() and r.event_key=e.event_key and r.event_at=e.event_at)
$$;
revoke all on function public.identity_notification_feed(timestamptz,text,integer),public.identity_notification_read(text,timestamptz),public.identity_notification_unread() from public,anon,authenticated;
grant execute on function public.identity_notification_feed(timestamptz,text,integer),public.identity_notification_read(text,timestamptz),public.identity_notification_unread() to authenticated;
commit;
