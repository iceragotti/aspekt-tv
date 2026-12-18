-- Preserve existing group membership and enforce contact blocks on new invitations.
begin;
create or replace function public.create_chat_group(
  group_name text,
  member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(trim(group_name)) not between 1 and 60 then
    raise exception 'Group name must be between 1 and 60 characters';
  end if;
  if exists (
    select 1
    from unnest(coalesce(member_ids, '{}'::uuid[])) requested(member_id)
    where requested.member_id = auth.uid()
       or not exists (
         select 1 from public.profiles p where p.id = requested.member_id
       )
       or public.messenger_contact_allowed(requested.member_id) is not true
  ) then
    raise exception 'A selected member is unavailable or blocked';
  end if;

  insert into public.chat_groups (name, created_by)
  values (trim(group_name), auth.uid())
  returning id into new_group_id;

  insert into public.chat_group_members (group_id, user_id, role)
  values (new_group_id, auth.uid(), 'owner');

  insert into public.chat_group_members (group_id, user_id, role)
  select new_group_id, member_id, 'member'
  from (
    select distinct unnest(coalesce(member_ids, '{}'::uuid[])) as member_id
  ) selected
  where member_id <> auth.uid();

  return new_group_id;
end;
$$;
revoke all on function public.create_chat_group(text,uuid[]) from public, anon;
grant execute on function public.create_chat_group(text,uuid[]) to authenticated;
alter policy chat_group_members_insert_owner on public.chat_group_members
with check (
  public.is_chat_group_owner(group_id)
  and (user_id = auth.uid() or public.messenger_contact_allowed(user_id))
);
commit;
