begin;
insert into auth.users(id,email) values
 ('71000000-0000-4000-8000-000000000001','repost-a@example.invalid'),
 ('71000000-0000-4000-8000-000000000002','repost-b@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by)
select id,'approved',now(),id from auth.users where id in ('71000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000002');
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('71000000-0000-4000-8000-000000000001','repost_a','A','beta'),
 ('71000000-0000-4000-8000-000000000002','repost_b','B','beta');
insert into identity_publishing.posts(id,owner_id,body,visibility,state,published_at)
values ('71000000-0000-4000-8000-000000000003','71000000-0000-4000-8000-000000000001','Original','followers','published',now());
insert into identity_graph.follows(follower,target,state) values
 ('71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001','accepted');
set local role authenticated;
select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000002',true);
select public.identity_repost_save('71000000-0000-4000-8000-000000000003','Quote');
select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if (select repost_count from public.identity_repost_summary('71000000-0000-4000-8000-000000000003')) is distinct from 1::bigint then raise exception 'Visible repost missing'; end if;
 if not exists(select 1 from public.identity_repost_feed() where post_id='71000000-0000-4000-8000-000000000003') then raise exception 'Feed repost missing'; end if;
end $test$;
reset role;
delete from identity_graph.follows where follower='71000000-0000-4000-8000-000000000002' and target='71000000-0000-4000-8000-000000000001';
set local role authenticated;
do $test$ begin
 if (select repost_count from public.identity_repost_summary('71000000-0000-4000-8000-000000000003')) is distinct from 0::bigint then raise exception 'Revoked repost counted'; end if;
 if exists(select 1 from public.identity_repost_feed() where post_id='71000000-0000-4000-8000-000000000003') then raise exception 'Revoked repost exposed'; end if;
 if has_schema_privilege(current_user,'identity_publishing','USAGE') then raise exception 'Private helper exposed'; end if;
end $test$;
reset role;
insert into identity_graph.follows(follower,target,state) values
 ('71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001','accepted');
update identity_publishing.posts set visibility='private' where id='71000000-0000-4000-8000-000000000003';
set local role authenticated;
do $test$ begin
 if (select repost_count from public.identity_repost_summary('71000000-0000-4000-8000-000000000003')) is distinct from 0::bigint then raise exception 'Private original repost counted'; end if;
 if exists(select 1 from public.identity_repost_feed() where post_id='71000000-0000-4000-8000-000000000003') then raise exception 'Private original repost exposed'; end if;
end $test$;
reset role;
update identity_publishing.posts set visibility='beta' where id='71000000-0000-4000-8000-000000000003';
set local role authenticated;
select public.identity_graph_action('71000000-0000-4000-8000-000000000002','block');
do $test$ begin
 if (select repost_count from public.identity_repost_summary('71000000-0000-4000-8000-000000000003')) is distinct from 0::bigint then raise exception 'Blocked repost counted'; end if;
 if exists(select 1 from public.identity_repost_feed() where post_id='71000000-0000-4000-8000-000000000003') then raise exception 'Blocked repost exposed'; end if;
end $test$;
reset role;
set local role anon;
do $test$ begin
 if has_function_privilege(current_user,'public.identity_repost_feed(timestamptz,uuid,uuid,integer)','EXECUTE') or has_function_privilege(current_user,'public.identity_repost_summary(uuid)','EXECUTE') then raise exception 'Anonymous repost access'; end if;
end $test$;
rollback;
