-- Review-only migration. No remote deployment.
begin;
create table public.identity_profiles (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
 display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
 biography text not null default '' check (char_length(biography)<=500),
 visibility text not null default 'private' check (visibility in ('private','beta')),
 avatar_path text check (avatar_path is null or avatar_path = owner_id::text || '/avatar.jpg')
);
alter table public.identity_profiles enable row level security;
revoke all on public.identity_profiles from public, anon, authenticated;
grant select on public.identity_profiles to authenticated;
grant insert (username,display_name,biography,visibility,avatar_path) on public.identity_profiles to authenticated;
grant update (username,display_name,biography,visibility,avatar_path) on public.identity_profiles to authenticated;
create policy identity_profiles_read on public.identity_profiles for select to authenticated
 using ((select public.beta_is_onboarded()) and (owner_id=(select auth.uid()) or visibility='beta'));
create policy identity_profiles_insert on public.identity_profiles for insert to authenticated
 with check ((select public.beta_is_onboarded()) and owner_id=(select auth.uid()));
create policy identity_profiles_update on public.identity_profiles for update to authenticated
 using ((select public.beta_is_onboarded()) and owner_id=(select auth.uid()))
 with check ((select public.beta_is_onboarded()) and owner_id=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('aspekt-identity-avatars','aspekt-identity-avatars',false,2097152,array['image/jpeg']);
-- Avatar reads are owner-only until cross-account image delivery is reviewed.
create policy identity_avatar_boundary on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'aspekt-identity-avatars' or ((select public.beta_is_onboarded()) and name=(select auth.uid())::text||'/avatar.jpg'))
 with check (bucket_id<>'aspekt-identity-avatars' or ((select public.beta_is_onboarded()) and name=(select auth.uid())::text||'/avatar.jpg'));
create policy identity_avatar_owner on storage.objects for all to authenticated
 using (bucket_id='aspekt-identity-avatars' and name=(select auth.uid())::text||'/avatar.jpg')
 with check (bucket_id='aspekt-identity-avatars' and name=(select auth.uid())::text||'/avatar.jpg');
commit;
