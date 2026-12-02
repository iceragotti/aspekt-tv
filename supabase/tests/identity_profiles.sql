begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','profile-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000002','profile-b@example.invalid'),
 ('10000000-0000-4000-8000-000000000003','profile-c@example.invalid');
insert into beta_security.members(user_id,state,approved_at,approved_by) values
 ('10000000-0000-4000-8000-000000000001','approved',now(),'10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','approved',now(),'10000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.identity_profiles(username,display_name) values ('profile_a','A');
insert into storage.objects(bucket_id,name) values ('aspekt-identity-avatars','10000000-0000-4000-8000-000000000001/avatar.jpg');
do $$ begin
 if (select visibility from public.identity_profiles where username='profile_a') is distinct from 'private' then raise exception 'default privacy failed'; end if;
 if (select count(*) from storage.objects where bucket_id='aspekt-identity-avatars')<>1 then raise exception 'owner avatar read failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.identity_profiles where username='profile_a') then raise exception 'private profile leaked'; end if;
 if exists(select 1 from storage.objects where bucket_id='aspekt-identity-avatars') then raise exception 'avatar leaked'; end if;
 update public.identity_profiles set display_name='wrong' where username='profile_a';
 if found then raise exception 'foreign update allowed'; end if;
 begin
  insert into storage.objects(bucket_id,name) values ('aspekt-identity-avatars','10000000-0000-4000-8000-000000000001/other.jpg');
  raise exception 'foreign upload allowed';
 exception when insufficient_privilege then null; end;
end $$;
insert into public.identity_profiles(username,display_name,visibility) values ('profile_b','B','beta');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 if not exists(select 1 from public.identity_profiles where username='profile_b') then raise exception 'beta visibility failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.identity_profiles) then raise exception 'unapproved profile read'; end if;
 begin
  insert into public.identity_profiles(username,display_name) values ('profile_c','C');
  raise exception 'unapproved profile insert';
 exception when insufficient_privilege then null; end;
 begin
  insert into storage.objects(bucket_id,name) values ('aspekt-identity-avatars','10000000-0000-4000-8000-000000000003/avatar.jpg');
  raise exception 'unapproved avatar insert';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform 1 from public.identity_profiles;
  raise exception 'anonymous profile access';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
