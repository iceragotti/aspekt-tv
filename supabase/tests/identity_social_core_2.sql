begin;
insert into auth.users(id,email) values
 ('73000000-0000-4000-8000-000000000001','core2-a@example.invalid'),
 ('73000000-0000-4000-8000-000000000002','core2-b@example.invalid'),
 ('73000000-0000-4000-8000-000000000003','core2-c@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by)
select id,'approved',now(),id from auth.users where email like 'core2-%@example.invalid';
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('73000000-0000-4000-8000-000000000001','core2_a','A','beta'),
 ('73000000-0000-4000-8000-000000000002','core2_b','B','beta'),
 ('73000000-0000-4000-8000-000000000003','core2_c','C','beta');
insert into identity_graph.follows(follower,target,state) values
 ('73000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000002','accepted'),
 ('73000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000003','pending');
insert into identity_publishing.posts(id,owner_id,body,visibility,state,published_at) values
 ('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000002','Followers','followers','published',now()),
 ('73000000-0000-4000-8000-000000000012','73000000-0000-4000-8000-000000000002','Private','private','published',now()),
 ('73000000-0000-4000-8000-000000000013','73000000-0000-4000-8000-000000000003','Discovery','beta','published',now()),
 ('73000000-0000-4000-8000-000000000014','73000000-0000-4000-8000-000000000003','Pending','followers','published',now()),
 ('73000000-0000-4000-8000-000000000015','73000000-0000-4000-8000-000000000002','','beta','draft',null);
insert into identity_publishing.images(post_id,object_path,validated) values
 ('73000000-0000-4000-8000-000000000015','73000000-0000-4000-8000-000000000015/73000000-0000-4000-8000-000000000016.jpg',true);

insert into public.video_review(id,owner_id,object_path,validated_at,state,processed_path) values
 ('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000002',
  '73000000-0000-4000-8000-000000000002/video.mp4',now(),'approved',
  '73000000-0000-4000-8000-000000000021/73000000-0000-4000-8000-000000000022.mp4');
insert into public.video_metadata(review_id,owner_id,title,kind) values
 ('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000002','Own released video','video');
insert into public.video_publications(review_id,published_by) values
 ('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
select public.identity_post_like('73000000-0000-4000-8000-000000000011',true);
select public.identity_bookmark_set('73000000-0000-4000-8000-000000000011',true);
do $test$
declare first_row record; second_row record;
begin
 if exists(select 1 from public.identity_social_video_options()) then raise exception 'Another owner video exposed'; end if;
 if (select array_agg(body order by body) from public.identity_social_feed('for_you'))
    is distinct from array['Discovery','Followers'] then raise exception 'Discovery visibility'; end if;
 if (select array_agg(body) from public.identity_social_feed('following'))
    is distinct from array['Followers'] then raise exception 'Following accepted-only'; end if;
 select * into first_row from public.identity_social_feed('for_you',p_limit=>1);
 select * into second_row from public.identity_social_feed('for_you',first_row.published_at,first_row.id,1);
 if first_row.body is distinct from 'Discovery' or second_row.body is distinct from 'Followers' then
  raise exception 'Cursor did not preserve order at equal timestamps';
 end if;
 if not exists(select 1 from public.identity_social_post_details(array[first_row.id,second_row.id,second_row.id,
  '73000000-0000-4000-8000-000000000012'::uuid]) where id=second_row.id and like_count=1 and liked_by_me and saved) then
  raise exception 'Viewer interaction summary missing';
 end if;
 if (select count(*) from public.identity_social_post_details(array[second_row.id,second_row.id,
  '73000000-0000-4000-8000-000000000012'::uuid]))<>1 then raise exception 'Batch exposed private post or repeated ID'; end if;
 begin
  perform public.identity_social_post_save(null,E' \n\t','beta',true,null);
  raise exception 'Empty post accepted';
 exception when invalid_parameter_value then null;
 end;
 begin
  perform public.identity_social_post_save(null,'','beta',true,'73000000-0000-4000-8000-000000000021');
  raise exception 'Another owner attached the video';
 exception when insufficient_privilege then null;
 end;
 perform public.identity_social_post_save(null,'Text','private',true,null);
end
$test$;

select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000002',true);
select public.identity_social_post_save('73000000-0000-4000-8000-000000000015','','beta',true,null);
do $test$
declare video_post uuid; video constant uuid:='73000000-0000-4000-8000-000000000021';
begin
 if not exists(select 1 from public.identity_social_video_options() where id=video and title='Own released video') then
  raise exception 'Owner cannot select an approved released video';
 end if;
 video_post:=public.identity_social_post_save(null,'','beta',true,video);
 perform public.identity_post_save(video_post,'Updated','beta',true);
 if not exists(select 1 from public.identity_social_post_details(array[video_post]) where video_id=video) then
  raise exception 'Approved video missing from post or removed by legacy edit';
 end if;
 if not exists(select 1 from public.identity_social_post_mine() where state='published' and body='' and has_image) then
  raise exception 'Validated photo could not be published without a caption';
 end if;
end $test$;

reset role;
update public.video_publications set revoked_at=now()
where review_id='73000000-0000-4000-8000-000000000021';
set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if not exists(
  select 1 from public.identity_social_feed('following') p
  cross join lateral public.identity_social_post_details(array[p.id]) d
  where p.body='Updated' and d.video_id is null
 ) then raise exception 'Revoked video exposed or text post lost'; end if;
end $test$;
reset role;
insert into identity_graph.blocks(blocker,target)
values ('73000000-0000-4000-8000-000000000002','73000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if exists(select 1 from public.identity_social_feed('following'))
 or exists(select 1 from public.identity_social_post_details(array['73000000-0000-4000-8000-000000000011'::uuid]))
 or exists(select 1 from public.identity_social_feed('for_you') where body='Followers' or body='') then
  raise exception 'Blocked post or details exposed';
 end if;
end $test$;
set local role anon;
do $test$ begin
 if has_function_privilege(current_user,'public.identity_social_feed(text,timestamp with time zone,uuid,integer)','EXECUTE')
 or has_function_privilege(current_user,'public.identity_social_post_details(uuid[])','EXECUTE')
 or has_function_privilege(current_user,'public.identity_social_post_save(uuid,text,text,boolean,uuid)','EXECUTE')
 or has_function_privilege(current_user,'public.identity_social_post_mine()','EXECUTE')
 or has_function_privilege(current_user,'public.identity_social_video_options()','EXECUTE') then
  raise exception 'Anonymous Social Core RPC access';
 end if;
end $test$;
rollback;
