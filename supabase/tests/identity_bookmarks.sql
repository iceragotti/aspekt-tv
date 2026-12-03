begin;
insert into auth.users(id,email) values
 ('72000000-0000-4000-8000-000000000001','saved-a@example.invalid'),
 ('72000000-0000-4000-8000-000000000002','saved-b@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by)
select id,'approved',now(),id from auth.users where id in ('72000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000002');
insert into public.identity_profiles(owner_id,username,display_name,visibility) values
 ('72000000-0000-4000-8000-000000000001','saved_a','A','beta'),
 ('72000000-0000-4000-8000-000000000002','saved_b','B','beta');
insert into identity_publishing.posts(id,owner_id,body,visibility,state,published_at)
values ('72000000-0000-4000-8000-000000000003','72000000-0000-4000-8000-000000000001','Original','beta','published',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000002',true);
select public.identity_bookmark_set('72000000-0000-4000-8000-000000000003',true);
select public.identity_bookmark_set('72000000-0000-4000-8000-000000000003',true);
do $test$ begin
 if public.identity_bookmark_status('72000000-0000-4000-8000-000000000003') is distinct from true then raise exception 'Bookmark missing'; end if;
 if (select count(*) from public.identity_bookmark_feed()) <> 1 then raise exception 'Bookmark duplicate or missing'; end if;
end $test$;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000001',true);
do $test$ begin
 if public.identity_bookmark_status('72000000-0000-4000-8000-000000000003') is distinct from false or exists(select 1 from public.identity_bookmark_feed()) then raise exception 'Other account bookmark exposed'; end if;
end $test$;
reset role;
update identity_publishing.posts set visibility='private' where id='72000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000002',true);
do $test$ begin
 if public.identity_bookmark_status('72000000-0000-4000-8000-000000000003') is not null or exists(select 1 from public.identity_bookmark_feed()) then raise exception 'Private original exposed'; end if;
end $test$;
select public.identity_bookmark_set('72000000-0000-4000-8000-000000000003',false);
reset role;
do $test$ begin
 if exists(select 1 from identity_publishing.bookmarks where user_id='72000000-0000-4000-8000-000000000002') then raise exception 'Removal failed'; end if;
end $test$;
set local role anon;
do $test$ begin
 if has_function_privilege(current_user,'public.identity_bookmark_set(uuid,boolean)','EXECUTE') or has_function_privilege(current_user,'public.identity_bookmark_status(uuid)','EXECUTE') or has_function_privilege(current_user,'public.identity_bookmark_feed(timestamptz,uuid,integer)','EXECUTE') then raise exception 'Anonymous bookmark access'; end if;
end $test$;
rollback;
