-- Review-only. Unvalidated uploads remain owner-only.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('aspekt-post-images','aspekt-post-images',false,5242880,array['image/jpeg']);
create table identity_publishing.images (
 post_id uuid primary key references identity_publishing.posts(id) on delete cascade,
 object_path text not null unique,
 validated boolean not null default false
);
alter table identity_publishing.images enable row level security;
revoke all on identity_publishing.images from public,anon,authenticated;
create function public.identity_post_image_allowed(p_path text,p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select public.beta_is_onboarded() and exists(
 select 1 from identity_publishing.posts p join public.identity_profiles i on i.owner_id=p.owner_id
 left join identity_publishing.images m on m.post_id=p.id
 where p_path=p.owner_id::text||'/'||p.id::text||'/image.jpg'
 and ( (p.owner_id=auth.uid() and (not p_write or (p.state='draft' and not coalesce(m.validated,false))))
 or (not p_write and m.validated is true and p.state='published' and identity_graph.approved(p.owner_id)
 and not identity_graph.blocked(auth.uid(),p.owner_id)
 and ((p.visibility='beta' and i.visibility='beta') or (p.visibility in ('followers','beta') and exists(
 select 1 from identity_graph.follows f where f.follower=auth.uid() and f.target=p.owner_id and f.state='accepted'))))))
$$;
revoke all on function public.identity_post_image_allowed(text,boolean) from public,anon,authenticated;
grant execute on function public.identity_post_image_allowed(text,boolean) to authenticated;
create policy post_images_read_boundary on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'aspekt-post-images' or public.identity_post_image_allowed(name,false));
create policy post_images_read on storage.objects for select to authenticated
 using(bucket_id='aspekt-post-images' and public.identity_post_image_allowed(name,false));
create policy post_images_insert_boundary on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'aspekt-post-images' or public.identity_post_image_allowed(name,true));
create policy post_images_insert on storage.objects for insert to authenticated
 with check(bucket_id='aspekt-post-images' and public.identity_post_image_allowed(name,true));
create policy post_images_no_update on storage.objects as restrictive for update to authenticated
 using(bucket_id<>'aspekt-post-images') with check(bucket_id<>'aspekt-post-images');
create policy post_images_no_delete on storage.objects as restrictive for delete to authenticated
 using(bucket_id<>'aspekt-post-images');
create policy post_images_no_anon on storage.objects as restrictive for all to anon
 using(bucket_id<>'aspekt-post-images') with check(bucket_id<>'aspekt-post-images');
-- Validation and cleanup are reserved for a trusted server worker, not client RPCs.
commit;
