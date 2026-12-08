-- Conversations: creator access only while setting up a brand new conversation
CREATE OR REPLACE FUNCTION public.conversation_in_setup(_uid uuid, _conv uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select _uid = auth.uid() and exists (select 1 from public.conversations c where c.id=_conv and c.created_by=_uid
    and not exists (select 1 from public.conversation_participants p where p.conversation_id=c.id and p.user_id=_uid))
$$;
REVOKE EXECUTE ON FUNCTION public.conversation_in_setup(uuid,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.conversation_in_setup(uuid,uuid) TO authenticated, service_role;
DROP POLICY IF EXISTS "read conversations" ON public.conversations;
CREATE POLICY "read conversations" ON public.conversations FOR SELECT TO authenticated
USING (public.can_read_conversation(auth.uid(), id) OR public.conversation_in_setup(auth.uid(), id));

-- Participants cannot clear their own left_at
CREATE OR REPLACE FUNCTION public.lock_participant_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if new.conversation_id <> old.conversation_id or new.user_id <> old.user_id then
    raise exception 'Conversation and member cannot be changed';
  end if;
  if old.left_at is not null and new.left_at is null and current_user in ('authenticated','anon') then
    raise exception 'You have left this conversation';
  end if;
  return new;
end $$;

-- Check-in schedules only for active pairings
DROP POLICY IF EXISTS "schedules partners" ON public.checkin_schedules;
CREATE POLICY "schedules partners" ON public.checkin_schedules FOR ALL TO authenticated
USING (public.in_pairing(auth.uid(), pairing_id) AND EXISTS (SELECT 1 FROM public.partner_pairings pp WHERE pp.id = pairing_id AND pp.is_active))
WITH CHECK (public.in_pairing(auth.uid(), pairing_id) AND EXISTS (SELECT 1 FROM public.partner_pairings pp WHERE pp.id = pairing_id AND pp.is_active));

-- Audit log writes only from internal functions
REVOKE EXECUTE ON FUNCTION public.admin_audit(text,text,uuid,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_audit(text,text,uuid,jsonb) TO service_role;

-- No self-assignment of seats (covers add member, open-seat add, application approval)
CREATE OR REPLACE FUNCTION public.assign_member_to_seat(_user uuid, _chapter uuid, _industry uuid, _application uuid DEFAULT NULL::uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare s public.industry_seats%rowtype; m_id uuid;
begin
  perform public.assert_chapter_manager(_chapter);
  if _user = auth.uid() then raise exception 'You cannot assign a seat to yourself. Another leader or administrator must do this.'; end if;
  select * into s from public.industry_seats where chapter_id=_chapter and industry_id=_industry for update;
  if s.id is null then raise exception 'That industry seat does not exist in this chapter'; end if;
  if s.status='occupied' and s.member_id<>_user then raise exception 'That industry seat is occupied'; end if;
  if s.status='reserved' and s.reserved_until>now() and s.reserved_for_application is distinct from _application then raise exception 'That industry seat is reserved until %',s.reserved_until; end if;
  if exists(select 1 from public.industry_seats where member_id=_user and status='occupied' and id<>s.id) then raise exception 'This member already holds an industry seat'; end if;
  update public.industry_seats set status='occupied',member_id=_user,occupied_since=coalesce(occupied_since,now()),reserved_for_application=null,reserved_until=null where id=s.id;
  select id into m_id from public.chapter_memberships where user_id=_user and chapter_id=_chapter and status<>'ended' order by started_at desc limit 1 for update;
  if m_id is null then
    insert into public.chapter_memberships(user_id,chapter_id,status,payment_status,started_at,is_demo)
    select _user,_chapter,'active','active',now(),coalesce(p.is_demo,false) from public.profiles p where p.id=_user returning id into m_id;
  else update public.chapter_memberships set status='active',ended_at=null,end_reason=null where id=m_id; end if;
  insert into public.user_roles(user_id,role) values(_user,'member') on conflict do nothing;
  delete from public.user_roles where user_id=_user and role='applicant';
  update public.profiles set industry_id=_industry,is_former_member=false where id=_user;
  insert into public.conversation_participants(conversation_id,user_id) select c.id,_user from public.conversations c where c.chapter_id=_chapter and c.kind='chapter' on conflict do nothing;
  update public.conversation_participants set left_at=null where user_id=_user and conversation_id in(select id from public.conversations where chapter_id=_chapter and kind='chapter');
  return m_id;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_assign_open_member(_user uuid, _chapter uuid, _industry uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE seat public.industry_seats%rowtype;
BEGIN
  PERFORM public.assert_chapter_manager(_chapter);
  IF _user = auth.uid() THEN RAISE EXCEPTION 'You cannot assign a seat to yourself. No member was added.'; END IF;
  SELECT * INTO seat FROM public.industry_seats WHERE chapter_id=_chapter AND industry_id=_industry FOR UPDATE;
  IF seat.id IS NULL OR seat.status <> 'open' THEN RAISE EXCEPTION 'That industry seat is no longer open in the chosen chapter. No member was added.'; END IF;
  RETURN public.admin_assign_member(_user,_chapter,_industry);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_assign_member(_user uuid, _chapter uuid, _industry uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare m uuid;
begin
  if _user = auth.uid() then raise exception 'You cannot assign a seat to yourself'; end if;
  m:=public.assign_member_to_seat(_user,_chapter,_industry,null);
  perform public.admin_audit('member_added','membership',m,jsonb_build_object('chapter_id',_chapter,'member_id',_user));
  return m;
end $function$;

CREATE OR REPLACE FUNCTION public.review_application(_application uuid, _decision application_status, _note text DEFAULT NULL::text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare a public.applications%rowtype; p integer;
begin
  select * into a from public.applications where id=_application for update;
  if a.id is null then raise exception 'Application not found'; end if;
  perform public.assert_chapter_manager(a.chapter_id);
  if a.user_id = auth.uid() then raise exception 'You cannot review your own application'; end if;
  if a.status in('approved','declined') then raise exception 'This application already has a final decision'; end if;
  if _decision not in('approved','waitlisted','declined','more_info') then raise exception 'Unsupported decision'; end if;
  if _decision='more_info' and nullif(btrim(_note),'') is null then raise exception 'Explain what information is needed'; end if;
  if _decision='approved' then
    if a.industry_id is null then
      if not public.is_admin(auth.uid()) or nullif(btrim(a.industry_other),'') is null then raise exception 'An EPN Administrator must add this industry before approval'; end if;
      insert into public.industries(name) values(btrim(a.industry_other)) returning id into a.industry_id;
      insert into public.industry_seats(chapter_id,industry_id) select c.id,a.industry_id from public.chapters c;
      update public.applications set industry_id=a.industry_id where id=a.id;
    end if;
    perform public.assign_member_to_seat(a.user_id,a.chapter_id,a.industry_id,a.id);
  elsif _decision='waitlisted' then
    if a.industry_id is null then raise exception 'An EPN Administrator must add this industry before waitlisting'; end if;
    select coalesce(max(position),0)+1 into p from public.seat_waitlist where chapter_id=a.chapter_id and industry_id=a.industry_id;
    insert into public.seat_waitlist(chapter_id,industry_id,application_id,position) values(a.chapter_id,a.industry_id,a.id,p) on conflict(application_id) do nothing;
  elsif _decision='declined' then update public.industry_seats set status='open' where reserved_for_application=a.id; end if;
  update public.applications set status=_decision,info_request=case when _decision='more_info' then _note else null end where id=a.id;
  insert into public.application_decisions(application_id,decided_by,decision,note) values(a.id,auth.uid(),_decision,_note);
  perform public.admin_audit('application_'||_decision,'application',a.id,jsonb_build_object('chapter_id',a.chapter_id,'applicant_id',a.user_id,'note',_note));
end $function$;

-- No self-service on own membership or payments
CREATE OR REPLACE FUNCTION public.admin_set_membership(_membership uuid, _status membership_status)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare m public.chapter_memberships%rowtype;
begin
  select * into m from public.chapter_memberships where id=_membership for update;
  if m.id is null then raise exception 'Membership not found'; end if;
  perform public.assert_chapter_manager(m.chapter_id);
  if m.user_id = auth.uid() then raise exception 'You cannot change your own membership'; end if;
  if _status not in('active','paused') then raise exception 'Use Remove member to end a membership'; end if;
  update public.chapter_memberships set status=_status where id=m.id;
  perform public.admin_audit('membership_'||_status,'membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'member_id',m.user_id));
end $function$;

CREATE OR REPLACE FUNCTION public.admin_set_payment(_membership uuid, _status payment_status, _renewal date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare m public.chapter_memberships%rowtype;
begin
  perform public.assert_admin();
  select * into m from public.chapter_memberships where id=_membership for update;
  if m.id is null then raise exception 'Membership not found'; end if;
  if m.user_id = auth.uid() then raise exception 'You cannot change your own payment status'; end if;
  update public.chapter_memberships set payment_status=_status,renewal_date=_renewal where id=m.id;
  perform public.admin_audit('payment_status_updated','membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'status',_status,'renewal_date',_renewal));
end $function$;

CREATE OR REPLACE FUNCTION public.admin_record_payment(_membership uuid, _amount_cents integer, _paid_on date, _method text, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare m public.chapter_memberships%rowtype;
begin
  perform public.assert_admin();
  if _amount_cents<=0 or _paid_on is null then raise exception 'Enter a positive amount and payment date'; end if;
  select * into m from public.chapter_memberships where id=_membership;
  if m.id is null then raise exception 'Membership not found'; end if;
  if m.user_id = auth.uid() then raise exception 'You cannot record a payment for yourself'; end if;
  insert into public.payment_records(membership_id,user_id,amount_cents,paid_on,method,note,recorded_by) values(m.id,m.user_id,_amount_cents,_paid_on,_method,_note,auth.uid());
  perform public.admin_audit('offline_payment_recorded','membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'amount_cents',_amount_cents,'paid_on',_paid_on));
end $function$;

-- Attendance and follow-ups only for members of the chapter
CREATE OR REPLACE FUNCTION public.mark_event_attendance(_event uuid, _user uuid, _status attendance_status)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare e public.events%rowtype;
begin
  select * into e from public.events where id=_event;
  if e.id is null then raise exception 'Event not found'; end if;
  perform public.assert_chapter_manager(e.chapter_id);
  if not exists (select 1 from public.chapter_memberships cm where cm.user_id=_user and cm.status<>'ended'
      and (e.chapter_id is null or cm.chapter_id=e.chapter_id)) then
    raise exception 'That person is not a member of this event''s chapter';
  end if;
  insert into public.event_attendance(event_id,user_id,status,marked_by) values(_event,_user,_status,auth.uid())
  on conflict(event_id,user_id) do update set status=excluded.status,marked_by=auth.uid();
  perform public.admin_audit('attendance_marked','event',e.id,jsonb_build_object('chapter_id',e.chapter_id,'member_id',_user,'status',_status));
end $function$;

CREATE OR REPLACE FUNCTION public.add_follow_up_note(_chapter uuid, _member uuid, _date date, _outcome text, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
begin
  perform public.assert_chapter_manager(_chapter);
  if not exists (select 1 from public.chapter_memberships cm where cm.user_id=_member and cm.chapter_id=_chapter and cm.status<>'ended') then
    raise exception 'That person is not a member of this chapter';
  end if;
  if nullif(btrim(_note),'') is null then raise exception 'Follow-up note is required'; end if;
  insert into public.follow_up_notes(chapter_id,member_id,author_id,note_date,outcome,note) values(_chapter,_member,auth.uid(),_date,_outcome,btrim(_note));
  perform public.admin_audit('follow_up_note_added','user',_member,jsonb_build_object('chapter_id',_chapter,'note_date',_date,'outcome',_outcome));
end $function$;