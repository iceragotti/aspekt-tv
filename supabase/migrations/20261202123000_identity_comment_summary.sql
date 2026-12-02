begin;
create function public.identity_comment_summary(p_post uuid) returns table(comment_count bigint)
language sql stable security definer set search_path='' as $$
 select count(*) from identity_publishing.comments c
 where c.post_id=p_post and c.deleted_at is null
 and identity_graph.approved(c.user_id) and not identity_graph.blocked(auth.uid(),c.user_id)
 and (c.parent_id is null or exists(select 1 from identity_publishing.comments p where p.id=c.parent_id and identity_graph.approved(p.user_id) and not identity_graph.blocked(auth.uid(),p.user_id)))
 having identity_publishing.post_visible(p_post) is true
$$;
drop function public.identity_comment_list(uuid,timestamptz,uuid,integer);
create function public.identity_comment_list(p_post uuid,p_after timestamptz default null,p_after_id uuid default null,p_limit integer default 30)
returns table(id uuid,parent_id uuid,username text,display_name text,body text,created_at timestamptz,owned_by_me boolean,edited_at timestamptz,is_deleted boolean)
language sql stable security definer set search_path='' as $$
 select c.id,c.parent_id,case when c.deleted_at is null then i.username else null end,
 case when c.deleted_at is null then i.display_name else null end,c.body,c.created_at,
 c.user_id=auth.uid() and c.deleted_at is null,case when c.deleted_at is null then c.edited_at else null end,c.deleted_at is not null
 from identity_publishing.comments c join public.identity_profiles i on i.owner_id=c.user_id
 where c.post_id=p_post and identity_publishing.post_visible(p_post)
 and identity_graph.approved(c.user_id) and not identity_graph.blocked(auth.uid(),c.user_id)
 and (c.parent_id is null or exists(select 1 from identity_publishing.comments p where p.id=c.parent_id and identity_graph.approved(p.user_id) and not identity_graph.blocked(auth.uid(),p.user_id)))
 and (c.deleted_at is null or exists(select 1 from identity_publishing.comments r where r.parent_id=c.id and r.deleted_at is null and identity_graph.approved(r.user_id) and not identity_graph.blocked(auth.uid(),r.user_id)))
 and ((p_after is null and p_after_id is null) or (c.created_at,c.id)>(p_after,p_after_id))
 order by c.created_at,c.id limit greatest(1,least(coalesce(p_limit,30),50))
$$;
revoke all on function public.identity_comment_summary(uuid),public.identity_comment_list(uuid,timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.identity_comment_summary(uuid),public.identity_comment_list(uuid,timestamptz,uuid,integer) to authenticated;
commit;
