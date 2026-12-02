begin;
create table identity_publishing.comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references identity_publishing.posts(id) on delete cascade,
 user_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 parent_id uuid,
 body text not null check(char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),
 unique(post_id,id),
 foreign key(post_id,parent_id) references identity_publishing.comments(post_id,id) on delete cascade
);
create index identity_comments_post on identity_publishing.comments(post_id,created_at,id);
alter table identity_publishing.comments enable row level security;
revoke all on identity_publishing.comments from public,anon,authenticated;
create function public.identity_comment_create(p_post uuid,p_parent uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if identity_publishing.post_visible(p_post) is not true or not exists(select 1 from public.identity_profiles where owner_id=auth.uid()) then
 raise exception 'Action unavailable' using errcode='42501';
 end if;
 if p_body is null or char_length(p_body)>2000 or char_length(btrim(p_body))=0 then raise exception 'Invalid comment' using errcode='22023'; end if;
 if p_parent is not null and not exists(select 1 from identity_publishing.comments c where c.id=p_parent and c.post_id=p_post and c.parent_id is null and identity_graph.approved(c.user_id) and not identity_graph.blocked(auth.uid(),c.user_id)) then
 raise exception 'Action unavailable' using errcode='42501';
 end if;
 insert into identity_publishing.comments(post_id,user_id,parent_id,body) values(p_post,auth.uid(),p_parent,btrim(p_body)) returning id into result_id;
 return result_id;
end $$;
create function public.identity_comment_list(p_post uuid,p_after timestamptz default null,p_after_id uuid default null,p_limit integer default 30)
returns table(id uuid,parent_id uuid,username text,display_name text,body text,created_at timestamptz,owned_by_me boolean)
language sql stable security definer set search_path='' as $$
 select c.id,c.parent_id,i.username,i.display_name,c.body,c.created_at,c.user_id=auth.uid()
 from identity_publishing.comments c join public.identity_profiles i on i.owner_id=c.user_id
 where c.post_id=p_post and identity_publishing.post_visible(p_post)
 and identity_graph.approved(c.user_id) and not identity_graph.blocked(auth.uid(),c.user_id)
 and (c.parent_id is null or exists(select 1 from identity_publishing.comments p where p.id=c.parent_id and identity_graph.approved(p.user_id) and not identity_graph.blocked(auth.uid(),p.user_id)))
 and ((p_after is null and p_after_id is null) or (c.created_at,c.id)>(p_after,p_after_id))
 order by c.created_at,c.id limit greatest(1,least(coalesce(p_limit,30),50))
$$;
revoke all on function public.identity_comment_create(uuid,uuid,text),public.identity_comment_list(uuid,timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.identity_comment_create(uuid,uuid,text),public.identity_comment_list(uuid,timestamptz,uuid,integer) to authenticated;
commit;
