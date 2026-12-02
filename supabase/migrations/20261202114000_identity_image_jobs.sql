begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('aspekt-post-images-clean','aspekt-post-images-clean',false,5242880,array['image/jpeg']);
create table identity_publishing.image_jobs(
 post_id uuid primary key references identity_publishing.posts(id) on delete cascade,
 attempts integer not null default 0,
 lease uuid, expires_at timestamptz,
 state text not null default 'queued' check(state in ('queued','running','done','failed'))
);
alter table identity_publishing.image_jobs enable row level security;
revoke all on identity_publishing.image_jobs from public,anon,authenticated;
create or replace function public.identity_post_image_allowed(p_path text,p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select public.beta_is_onboarded() and exists(select 1 from identity_publishing.posts p
 where p.owner_id=auth.uid() and p_path=p.owner_id::text||'/'||p.id::text||'/image.jpg'
 and (not p_write or p.state='draft'))
$$;
create function public.identity_clean_image_allowed(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.beta_is_onboarded() and exists(
 select 1 from identity_publishing.images m join identity_publishing.posts p on p.id=m.post_id
 join public.identity_profiles i on i.owner_id=p.owner_id
 where m.validated and m.object_path=p_path and identity_graph.approved(p.owner_id)
 and not identity_graph.blocked(auth.uid(),p.owner_id)
 and (p.owner_id=auth.uid() or (p.state='published' and
 ((p.visibility='beta' and i.visibility='beta') or (p.visibility in ('followers','beta') and exists(
 select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=p.owner_id and f.state='accepted'))))))
$$;
revoke all on function public.identity_clean_image_allowed(text) from public,anon,authenticated;
grant execute on function public.identity_clean_image_allowed(text) to authenticated;
create policy clean_image_read_boundary on storage.objects as restrictive for select to authenticated using(bucket_id<>'aspekt-post-images-clean' or public.identity_clean_image_allowed(name));
create policy clean_image_read on storage.objects for select to authenticated using(bucket_id='aspekt-post-images-clean' and public.identity_clean_image_allowed(name));
create policy clean_image_insert_boundary on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'aspekt-post-images-clean');
create policy clean_image_update_boundary on storage.objects as restrictive for update to authenticated using(bucket_id<>'aspekt-post-images-clean') with check(bucket_id<>'aspekt-post-images-clean');
create policy clean_image_delete_boundary on storage.objects as restrictive for delete to authenticated using(bucket_id<>'aspekt-post-images-clean');
create policy clean_image_anon_boundary on storage.objects as restrictive for all to anon using(bucket_id<>'aspekt-post-images-clean') with check(bucket_id<>'aspekt-post-images-clean');
create function public.identity_image_claim() returns table(post_id uuid,source_path text,lease uuid)
language plpgsql security definer set search_path='' as $$
begin
 insert into identity_publishing.image_jobs(post_id)
 select p.id from identity_publishing.posts p join storage.objects o on o.bucket_id='aspekt-post-images' and o.name=p.owner_id::text||'/'||p.id::text||'/image.jpg'
 on conflict do nothing;
 update identity_publishing.image_jobs j set state='failed' where j.state='running' and j.expires_at<now() and j.attempts>=3;
 return query with candidate as (
 select j.post_id from identity_publishing.image_jobs j where j.attempts<3 and (j.state='queued' or (j.state='running' and j.expires_at<now()))
 order by j.post_id for update skip locked limit 1
 ), claimed as (
 update identity_publishing.image_jobs j set state='running',attempts=j.attempts+1,lease=gen_random_uuid(),expires_at=now()+interval '5 minutes'
 from candidate c where j.post_id=c.post_id returning j.post_id,j.lease
 ) select c.post_id,p.owner_id::text||'/'||p.id::text||'/image.jpg',c.lease from claimed c join identity_publishing.posts p on p.id=c.post_id;
end $$;
create function public.identity_image_finish(p_post uuid,p_lease uuid,p_success boolean) returns void
language plpgsql security definer set search_path='' as $$
declare path text:=p_post::text||'/'||p_lease::text||'.jpg'; n integer;
begin
 update identity_publishing.image_jobs j set state=case when p_success then 'done' when attempts>=3 then 'failed' else 'queued' end
 where j.post_id=p_post and j.lease=p_lease and j.state='running' and j.expires_at>now() returning attempts into n;
 if not found then raise exception 'Stale lease'; end if;
 if p_success then
 if not exists(select 1 from storage.objects where bucket_id='aspekt-post-images-clean' and name=path) then raise exception 'Missing output'; end if;
 insert into identity_publishing.images(post_id,object_path,validated) values(p_post,path,true)
 on conflict(post_id) do update set object_path=excluded.object_path,validated=true;
 end if;
end $$;
create function public.identity_image_orphans() returns table(bucket_id text,name text)
language sql security definer set search_path='' as $$
 select o.bucket_id,o.name from storage.objects o where o.created_at<now()-interval '1 hour' and (
 (o.bucket_id='aspekt-post-images' and not exists(select 1 from identity_publishing.posts p where o.name=p.owner_id::text||'/'||p.id::text||'/image.jpg'))
 or (o.bucket_id='aspekt-post-images-clean' and not exists(select 1 from identity_publishing.images m where m.object_path=o.name)
 and not exists(select 1 from identity_publishing.image_jobs j where j.state='running' and j.expires_at>now() and o.name=j.post_id::text||'/'||j.lease::text||'.jpg')))
 limit 100
$$;
revoke all on function public.identity_image_claim(),public.identity_image_finish(uuid,uuid,boolean),public.identity_image_orphans() from public,anon,authenticated;
grant execute on function public.identity_image_claim(),public.identity_image_finish(uuid,uuid,boolean),public.identity_image_orphans() to service_role;
commit;
