
-- 1. Participants cannot move their row to another conversation or user
drop policy if exists "update own participation" on public.conversation_participants;
create policy "update own participation" on public.conversation_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create or replace function public.lock_participant_identity() returns trigger language plpgsql set search_path = public as $$
begin
  if new.conversation_id <> old.conversation_id or new.user_id <> old.user_id then
    raise exception 'Conversation and member cannot be changed';
  end if;
  return new;
end $$;
create trigger participants_lock_identity before update on public.conversation_participants
  for each row execute function public.lock_participant_identity();

-- 2. Leaving a group or direct conversation ends read access (partner spaces stay read-only for both partners)
create or replace function public.can_read_conversation(_uid uuid, _conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _uid = auth.uid() and exists (select 1 from public.conversations c where c.id=_conv and (
    (c.kind='chapter' and public.can_access_chapter(_uid, c.chapter_id))
    or (c.kind<>'chapter' and exists (select 1 from public.conversation_participants p where p.conversation_id=c.id and p.user_id=_uid
         and (p.left_at is null or c.kind='partner')))))
$$;

-- 3-10. Helper checks only answer for the signed-in caller
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select _user_id = auth.uid() and exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_admin(_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _uid = auth.uid() and public.has_role(_uid, 'epn_admin')
$$;
create or replace function public.in_pairing(_uid uuid, _pairing uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _uid = auth.uid() and exists (select 1 from public.partner_pairing_members where pairing_id=_pairing and user_id=_uid)
$$;
create or replace function public.is_active_partner(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (_a = auth.uid() or _b = auth.uid()) and exists (select 1 from public.partner_pairing_members x join public.partner_pairing_members y on x.pairing_id=y.pairing_id
    join public.partner_pairings p on p.id=x.pairing_id where p.is_active and x.user_id=_a and y.user_id=_b and _a<>_b)
$$;
create or replace function public.can_view_owned(_viewer uuid, _owner uuid, _vis public.visibility)
returns boolean language sql stable security definer set search_path = public as $$
  select _viewer = auth.uid() and (_viewer=_owner
    or (_vis in ('partner','chapter') and public.is_active_partner(_viewer,_owner))
    or (_vis='chapter' and public.shares_chapter(_viewer,_owner)))
$$;
create or replace function public.can_view_poll(_uid uuid, _p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _uid = auth.uid() and exists (select 1 from public.polls p where p.id=_p and (
    (p.chapter_id is not null and public.can_access_chapter(_uid, p.chapter_id))
    or (p.announcement_id is not null and public.can_view_announcement(_uid, p.announcement_id))))
$$;
create or replace function public.can_view_event(_uid uuid, _event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _uid = auth.uid() and exists (select 1 from public.events e where e.id=_event and (
    (e.chapter_id is null and (public.is_admin(_uid) or exists (select 1 from public.chapter_memberships m where m.user_id=_uid and m.status='active') or exists(select 1 from public.chapter_leaders l where l.user_id=_uid)))
    or public.can_access_chapter(_uid, e.chapter_id)))
$$;
create or replace function public.can_write_conversation(_uid uuid, _conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _uid = auth.uid() and exists (select 1 from public.conversations c where c.id=_conv and (
    (c.kind='chapter' and public.can_access_chapter(_uid, c.chapter_id))
    or (c.kind<>'chapter' and exists (select 1 from public.conversation_participants p where p.conversation_id=c.id and p.user_id=_uid and p.left_at is null))))
$$;

do $$ declare f text; begin
  foreach f in array array['has_role(uuid, public.app_role)','is_admin(uuid)','in_pairing(uuid, uuid)','is_active_partner(uuid, uuid)',
    'can_view_owned(uuid, uuid, public.visibility)','can_view_poll(uuid, uuid)','can_view_event(uuid, uuid)',
    'can_write_conversation(uuid, uuid)','can_read_conversation(uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 11. App settings readable only by leaders and admins
drop policy if exists "settings read" on public.app_settings;
create policy "settings read" on public.app_settings for select to authenticated
  using (public.is_admin(auth.uid()) or exists (select 1 from public.chapter_leaders where user_id = auth.uid()));
