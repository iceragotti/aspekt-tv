-- Requires the separately provisioned Identity Graph baseline. Never silently fall back.
begin;
do $$
begin
  if to_regprocedure('identity_graph.blocked(uuid,uuid)') is null
     or to_regclass('identity_graph.blocks') is null then
    raise exception 'Identity Graph baseline missing; stop migration';
  end if;
end $$;

-- Only the caller's own pair can be checked; no arbitrary pair enumeration.
-- Retain legacy blocks until their reconciliation has been explicitly approved.
create function public.messenger_contact_allowed(p_target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and p_target is not null
    and auth.uid() <> p_target
    and identity_graph.blocked(auth.uid(), p_target) is false
    and not exists (
      select 1 from public.blocked_users b
      where (b.blocker_id = auth.uid() and b.blocked_id = p_target)
         or (b.blocker_id = p_target and b.blocked_id = auth.uid())
    );
$$;
revoke all on function public.messenger_contact_allowed(uuid) from public, anon, authenticated;
grant execute on function public.messenger_contact_allowed(uuid) to authenticated;

alter policy messages_insert_not_blocked on public.messages
with check (
  auth.uid() = sender_id
  and (image_path is null or left(image_path, char_length(auth.uid()::text) + 1) = auth.uid()::text || '/')
  and (
    (group_id is null and receiver_id is not null and public.messenger_contact_allowed(receiver_id))
    or (group_id is not null and receiver_id is null and public.is_chat_group_member(group_id))
  )
);
-- Existing group membership semantics deliberately unchanged.
commit;
