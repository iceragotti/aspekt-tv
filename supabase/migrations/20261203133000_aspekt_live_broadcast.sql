begin;
-- Notify connected clients without putting message bodies or author IDs on
-- the wire. The subsequent SELECT applies the current per-viewer RLS.
create policy aspekt_live_chat_broadcast_read on realtime.messages
 for select to authenticated
 using (realtime.topic()='aspekt-live-chat'
        and extension='broadcast'
        and public.beta_is_onboarded());
create function public.aspekt_live_chat_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send('{}'::jsonb, 'changed', 'aspekt-live-chat', true);
 return null;
end
$$;
revoke all on function public.aspekt_live_chat_changed() from public, anon, authenticated;
create trigger aspekt_live_chat_changed after insert or update on public.aspekt_live_messages
 for each statement execute function public.aspekt_live_chat_changed();
do $live$
begin
 if exists (select 1 from pg_publication_tables
            where pubname='supabase_realtime' and schemaname='public' and tablename='aspekt_live_messages') then
  alter publication supabase_realtime drop table public.aspekt_live_messages;
 end if;
end
$live$;
commit;
