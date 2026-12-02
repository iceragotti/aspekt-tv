begin;
create function public.identity_post_image_path(p_post uuid) returns text
language sql stable security definer set search_path='' as $$
 select m.object_path from identity_publishing.images m
 where m.post_id=p_post and m.validated
 and public.identity_clean_image_allowed(m.object_path)
$$;
revoke all on function public.identity_post_image_path(uuid) from public,anon,authenticated;
grant execute on function public.identity_post_image_path(uuid) to authenticated;
commit;
