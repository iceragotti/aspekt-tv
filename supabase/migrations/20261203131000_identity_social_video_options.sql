begin;
-- Only the composer needs this projection. The closed-beta library and
-- catalog retain their existing execute restrictions.
create function public.identity_social_video_options()
returns table(id uuid,title text)
language sql stable security definer set search_path='' as $$
 select v.id,m.title
 from public.video_publications p
 join public.video_review v on v.id=p.review_id
 join public.video_metadata m on m.review_id=v.id and m.owner_id=v.owner_id
 where auth.uid() is not null and public.beta_is_onboarded()
 and v.owner_id=auth.uid() and p.revoked_at is null
 and v.state='approved' and v.processed_path is not null
 order by p.published_at desc,v.id desc limit 100
$$;
revoke all on function public.identity_social_video_options() from public,anon,authenticated;
grant execute on function public.identity_social_video_options() to authenticated;
commit;
