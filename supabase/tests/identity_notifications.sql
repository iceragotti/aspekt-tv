begin;
insert into auth.users(id,email) values
 ('73000000-0000-4000-8000-000000000001','notify-a@example.invalid'),
 ('73000000-0000-4000-8000-000000000002','notify-b@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by)
select id,'approved',now(),id from auth.users where id in ('73000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000002');
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('73000000-0000-4000-8000-000000000001','notify_a','A','beta'),
 ('73000000-0000-4000-8000-000000000002','notify_b','B','beta');
insert into identity_publishing.posts(id,owner_id,body,visibility,state,published_at)
values ('73000000-0000-4000-8000-000000000003','73000000-0000-4000-8000-000000000001','Original','beta','published',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000002',true);
select public.identity_post_like('73000000-0000-4000-8000-000000000003',true);
select public.identity_comment_create('73000000-0000-4000-8000-000000000003',null,'Test');
select public.identity_repost_save('73000000-0000-4000-8000-000000000003','Test');
select public.identity_graph_action('73000000-0000-4000-8000-000000000001','follow');
do $test$ begin
 if exists(select 1 from public.identity_notification_feed()) or public.identity_notification_unread()<>0 then raise exception 'Actor received own events'; end if;
end $test$;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if public.identity_notification_unread()<>4 or (select count(distinct kind) from public.identity_notification_feed())<>4 then raise exception 'Missing activity'; end if;
end $test$;
select public.identity_notification_read(event_key,event_at) from public.identity_notification_feed() where kind='like';
do $test$ begin
 if public.identity_notification_unread()<>3 or not exists(select 1 from public.identity_notification_feed() where kind='like' and is_read) then raise exception 'Read state incorrect'; end if;
end $test$;
do $test$ begin
 if (select count(*) from public.identity_notification_feed() n cross join lateral public.identity_notification_post(n.event_key,n.event_at) p where n.post_id is not null)<>3 then raise exception 'Original lookup failed'; end if;
end $test$;
select public.identity_notification_preferences_set(false,true,true);
do $test$ begin
 if exists(select 1 from public.identity_notification_feed() where kind in ('like','repost')) or public.identity_notification_unread()<>2 then raise exception 'Reaction preference ignored'; end if;
end $test$;
select public.identity_notification_preferences_set(true,true,true);
select public.identity_notification_read_all();
select public.identity_notification_read_all();
do $test$ begin
 if public.identity_notification_unread()<>0 or exists(select 1 from public.identity_notification_feed() where not is_read) then raise exception 'Mark all failed'; end if;
end $test$;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000002',true);
select public.identity_notification_read_all();
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
reset role;
update identity_publishing.posts set visibility='private' where id='73000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if (select count(*) from public.identity_notification_feed())<>1 or public.identity_notification_unread()<>0 then raise exception 'Revoked post activity exposed'; end if;
end $test$;
do $test$ begin
 if exists(select 1 from public.identity_notification_post('like:73000000-0000-4000-8000-000000000003:73000000-0000-4000-8000-000000000002',now())) then raise exception 'Private original exposed'; end if;
end $test$;
select public.identity_graph_action('73000000-0000-4000-8000-000000000002','block');
do $test$ begin
 if exists(select 1 from public.identity_notification_feed()) or public.identity_notification_unread()<>0 then raise exception 'Blocked activity exposed'; end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if has_function_privilege(current_user,'public.identity_notification_post(text,timestamptz)','EXECUTE') or has_function_privilege(current_user,'public.identity_notification_preferences_set(boolean,boolean,boolean)','EXECUTE') or has_function_privilege(current_user,'public.identity_notification_preferences()','EXECUTE') or has_function_privilege(current_user,'public.identity_notification_read_all()','EXECUTE') or has_function_privilege(current_user,'public.identity_notification_feed(timestamptz,text,integer)','EXECUTE') or has_function_privilege(current_user,'public.identity_notification_read(text,timestamptz)','EXECUTE') or has_function_privilege(current_user,'public.identity_notification_unread()','EXECUTE') then raise exception 'Anonymous notification access'; end if;
end $test$;
rollback;
