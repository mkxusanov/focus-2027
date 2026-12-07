-- FOCUS V3 development migration. Run only in a dedicated test project.
begin;
create schema focus_private;
revoke all on schema focus_private from public, anon, authenticated;
grant usage on schema focus_private to authenticated;
create table public.focus_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  state jsonb,
  updated_at timestamptz not null default now(),
  constraint focus_state_shape check (
    state is null or (
      jsonb_typeof(state) = 'object' and
      octet_length(state::text) <= 2000000 and
      state @> '{"version":1}'::jsonb
    )
  )
);
alter table public.focus_workspaces enable row level security;
revoke all on public.focus_workspaces from public, anon, authenticated;
grant select on public.focus_workspaces to authenticated;
create policy focus_read_own on public.focus_workspaces
  for select to authenticated using ((select auth.uid()) = owner_id);

-- Only this RPC writes. Owner must match the caller, including during auth changes.
-- Revision zero is used for a new workspace. A cleared workspace keeps a revision
-- (a tombstone), so stale devices cannot resurrect it silently.
create function focus_private.focus_save_impl(p_owner uuid, p_expected bigint, p_state jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  saved bigint;
  current_rev bigint;
begin
  if caller is null or p_owner is distinct from caller then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  if p_expected is null or p_expected < 0 or p_expected >= 9007199254740991 then
    raise exception 'Invalid revision' using errcode = '22023';
  end if;
  if p_state is not null and (
    jsonb_typeof(p_state) <> 'object'
    or octet_length(p_state::text) > 2000000
    or not (p_state @> '{"version":1}'::jsonb)
    or not (p_state ?& array['tasks','ielts','sat','transactions','sessions','errors','habits','settings'])
    or exists (select 1 from unnest(array['tasks','ielts','sat','transactions','sessions','errors']) as k where jsonb_typeof(p_state -> k) is distinct from 'array')
    or jsonb_typeof(p_state -> 'habits') is distinct from 'object'
    or jsonb_typeof(p_state -> 'settings') is distinct from 'object'
  ) then
    raise exception 'Invalid workspace' using errcode = '22023';
  end if;
  if p_expected = 0 then
    insert into public.focus_workspaces(owner_id, revision, state)
      values (caller, 1, p_state)
      on conflict (owner_id) do nothing
      returning revision into saved;
  else
    update public.focus_workspaces
      set revision = revision + 1, state = p_state, updated_at = now()
      where owner_id = caller and revision = p_expected
      returning revision into saved;
  end if;
  if saved is not null then
    return jsonb_build_object('status','saved','revision',saved);
  end if;
  select revision into current_rev from public.focus_workspaces where owner_id = caller;
  return jsonb_build_object('status','conflict','revision',coalesce(current_rev,0));
end;
$$;
revoke all on function focus_private.focus_save_impl(uuid,bigint,jsonb) from public, anon, authenticated;
grant execute on function focus_private.focus_save_impl(uuid,bigint,jsonb) to authenticated;
create function public.focus_save(p_owner uuid, p_expected bigint, p_state jsonb)
returns jsonb language sql security invoker set search_path = ''
as $wrapper$ select focus_private.focus_save_impl(p_owner, p_expected, p_state); $wrapper$;
revoke all on function public.focus_save(uuid,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.focus_save(uuid,bigint,jsonb) to authenticated;
commit;
