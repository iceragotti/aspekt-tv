begin;
create function public.identity_profile_visible(p_owner uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.beta_is_onboarded() and (p_owner=auth.uid() or
 (identity_graph.approved(p_owner) and not identity_graph.blocked(auth.uid(),p_owner)))
$$;
revoke all on function public.identity_profile_visible(uuid) from public,anon,authenticated;
grant execute on function public.identity_profile_visible(uuid) to authenticated;
create policy identity_profiles_graph_boundary on public.identity_profiles as restrictive for select to authenticated
 using (public.identity_profile_visible(owner_id));
create function public.identity_graph_blocks() returns table(owner_id uuid,username text)
language sql stable security definer set search_path='' as $$
 select p.owner_id,p.username from identity_graph.blocks b join public.identity_profiles p on p.owner_id=b.target
 where public.beta_is_onboarded() and b.blocker=auth.uid() order by p.username
$$;
revoke all on function public.identity_graph_blocks() from public,anon,authenticated;
grant execute on function public.identity_graph_blocks() to authenticated;
commit;
