-- Disposable PostgreSQL CI only. No production/staging DB is accessed.
-- Run AFTER migration and existing tests to prove fail-closed semantics.
begin;
-- Seed dummy fixture data using privileged CI database role.
insert into public.video_drafts(owner_id,title,format)
values ('00000000-0000-4000-8000-000000000001','Testvideo','video');
insert into storage.objects(bucket_id,name,owner_id)
values ('aspekt-video-private','00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000080.mp4','00000000-0000-4000-8000-000000000001');
insert into beta_security.members(user_id,state)
values ('00000000-0000-4000-8000-000000000001','invited'),
       ('00000000-0000-4000-8000-000000000002','password_set');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
 if public.beta_is_onboarded() then raise exception 'Invited account incorrectly approved'; end if;
 if exists(select 1 from public.video_drafts) then raise exception 'Invited account read private draft'; end if;
 if exists(select 1 from storage.objects where bucket_id='aspekt-video-private') then
   raise exception 'Invited account read private storage';
 end if;
 begin
  insert into public.video_drafts(title,format) values ('Forbidden','video');
  raise exception 'Invited account inserted draft';
 exception when insufficient_privilege then null; end;
 begin
  insert into storage.objects(bucket_id,name)
    values ('aspekt-video-private','00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000081.mp4');
  raise exception 'Invited account inserted private object';
 exception when insufficient_privilege then null; end;
 begin
   perform public.video_register_upload('00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000080.mp4');
   raise exception 'Privileged upload RPC remained callable';
 exception when insufficient_privilege then null; end;
 begin
   update beta_security.members set state='approved' where user_id=auth.uid();
   raise exception 'Self approval succeeded';
 exception when insufficient_privilege or invalid_schema_name then null; end;
end $$;
-- Password-set (but not approved) user also blocked.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$
begin
 if public.beta_is_onboarded() then raise exception 'Password-set user incorrectly approved'; end if;
 if exists(select 1 from storage.objects where bucket_id='aspekt-video-private') then
  raise exception 'Password-set user could read video storage'; end if;
end $$;
reset role;
-- Only simulated privileged CI server may approve user. Not exposed via client RPC.
update beta_security.members set state='approved',
 approved_at=now(), approved_by='00000000-0000-4000-8000-000000000003'
where user_id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
 if not public.beta_is_onboarded() then raise exception 'Approved dummy user was blocked'; end if;
 if (select count(*) from public.video_drafts)<>1 then
   raise exception 'Approved owner cannot read private draft'; end if;
 if (select count(*) from storage.objects where bucket_id='aspekt-video-private')<>1 then
   raise exception 'Approved owner cannot read private storage'; end if;
end $$;
reset role;
-- Revocation must be reflected in the NEXT statement, even if auth JWT remains valid.
update beta_security.members set state='revoked', approved_at=null, approved_by=null
where user_id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
 if public.beta_is_onboarded() then raise exception 'Revoked user remained approved'; end if;
 if exists(select 1 from public.video_drafts) then raise exception 'Revoked user read drafts'; end if;
 if exists(select 1 from storage.objects where bucket_id='aspekt-video-private') then
   raise exception 'Revoked user read private storage'; end if;
end $$;
rollback;
