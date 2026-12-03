begin;
create table identity_publishing.live_debates (
 post_id uuid primary key references identity_publishing.posts(id) on delete cascade,
 host_id uuid not null references public.identity_profiles(owner_id) on delete cascade,
 question text not null check (char_length(question) between 1 and 300 and question ~ '[^[:space:]]'),
 summary text check (char_length(summary) between 1 and 2000 and summary ~ '[^[:space:]]'),
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 check ((summary is null) = (finished_at is null))
);
create unique index live_debates_single_open on identity_publishing.live_debates ((true)) where finished_at is null;
alter table identity_publishing.live_debates enable row level security;
revoke all on identity_publishing.live_debates from public, anon, authenticated;

create function public.aspekt_live_debates(p_posts uuid[] default null)
returns table(post_id uuid,host_id uuid,question text,summary text,finished_at timestamptz)
language sql stable security definer set search_path='' as $$
 select d.post_id,d.host_id,d.question,d.summary,d.finished_at
 from identity_publishing.live_debates d
 where public.beta_is_onboarded()
 and case when p_posts is null then d.finished_at is null
          else d.post_id=any(p_posts[1:50]) end
 and (identity_publishing.post_visible(d.post_id)
      or (p_posts is null and d.host_id=auth.uid() and public.trust_is_staff()))
$$;

create function public.aspekt_live_debate_open(p_post uuid,p_question text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.beta_is_onboarded() is not true or public.trust_is_staff() is not true then
  raise exception 'Action unavailable' using errcode='42501';
 end if;
 if not exists(select 1 from identity_publishing.posts p
               where p.id=p_post and p.owner_id=auth.uid() and p.state='published'
               and p.visibility in ('followers','beta') and p.body ~ '[^[:space:]]') then
  raise exception 'A shared published post is required' using errcode='22023';
 end if;
 insert into identity_publishing.live_debates(post_id,host_id,question)
 values (p_post,auth.uid(),btrim(p_question));
end
$$;

create function public.aspekt_live_debate_finish(p_post uuid,p_summary text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.beta_is_onboarded() is not true or public.trust_is_staff() is not true then
  raise exception 'Action unavailable' using errcode='42501';
 end if;
 if p_summary is null or p_summary !~ '[^[:space:]]' then
  raise exception 'A summary is required' using errcode='22023';
 end if;
 update identity_publishing.live_debates set summary=btrim(p_summary),finished_at=now()
 where post_id=p_post and host_id=auth.uid() and finished_at is null;
 if not found then raise exception 'Action unavailable' using errcode='42501'; end if;
end
$$;

revoke all on function public.aspekt_live_debates(uuid[]), public.aspekt_live_debate_open(uuid,text),
 public.aspekt_live_debate_finish(uuid,text) from public, anon, authenticated;
grant execute on function public.aspekt_live_debates(uuid[]), public.aspekt_live_debate_open(uuid,text),
 public.aspekt_live_debate_finish(uuid,text) to authenticated;
commit;
