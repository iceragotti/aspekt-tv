begin;
alter table identity_publishing.comments add column edited_at timestamptz;
alter table identity_publishing.comments add column deleted_at timestamptz;
alter table identity_publishing.comments drop constraint comments_body_check;
alter table identity_publishing.comments add constraint comments_body_check check((deleted_at is not null and body='') or (deleted_at is null and char_length(btrim(body)) between 1 and 2000));
create function public.identity_comment_edit(p_comment uuid,p_body text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_body is null or char_length(p_body)>2000 or char_length(btrim(p_body))=0 then raise exception 'Invalid comment' using errcode='22023'; end if;
 update identity_publishing.comments c set body=btrim(p_body),edited_at=now()
 where c.id=p_comment and c.user_id=auth.uid() and c.deleted_at is null and identity_publishing.post_visible(c.post_id);
 if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
end $$;
create function public.identity_comment_delete(p_comment uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.beta_is_onboarded() is not true then raise exception 'Action unavailable' using errcode='42501'; end if;
 update identity_publishing.comments c set body='',deleted_at=now()
 where c.id=p_comment and c.user_id=auth.uid() and c.deleted_at is null;
 if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
end $$;
revoke all on function public.identity_comment_edit(uuid,text),public.identity_comment_delete(uuid) from public,anon,authenticated;
grant execute on function public.identity_comment_edit(uuid,text),public.identity_comment_delete(uuid) to authenticated;
commit;
