DROP POLICY IF EXISTS "periods manage" ON public.partner_periods;
DROP POLICY IF EXISTS "pairings manage" ON public.partner_pairings;
DROP POLICY IF EXISTS "pairing members manage" ON public.partner_pairing_members;
DROP POLICY IF EXISTS "payments admin" ON public.payment_records;
DROP POLICY IF EXISTS "attendance manage" ON public.event_attendance;
DROP POLICY IF EXISTS "settings admin" ON public.app_settings;
DROP POLICY IF EXISTS "follow ups leaders" ON public.follow_up_notes;

CREATE POLICY "leaders read chapter payments" ON public.payment_records FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.chapter_memberships m WHERE m.id=membership_id AND public.is_chapter_leader(auth.uid(),m.chapter_id)));
CREATE POLICY "leaders read follow ups" ON public.follow_up_notes FOR SELECT TO authenticated
USING (public.is_chapter_leader(auth.uid(),chapter_id));

CREATE OR REPLACE FUNCTION public.create_partner_period(_chapter uuid,_starts date,_ends date,_groups jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare period_id uuid; pairing_id uuid; g jsonb; total integer; distinct_total integer;
begin
  perform public.assert_chapter_manager(_chapter);
  if _ends<=_starts or jsonb_array_length(_groups)=0 then raise exception 'Choose a valid rotation and at least one pairing'; end if;
  with elems as(select e.value::uuid uid from jsonb_array_elements(_groups) g cross join lateral jsonb_array_elements_text(g.value) e(value)) select count(*),count(distinct uid) into total,distinct_total from elems;
  if total<>distinct_total then raise exception 'A member can appear only once in a rotation'; end if;
  if exists(with elems as(select e.value::uuid uid from jsonb_array_elements(_groups) g cross join lateral jsonb_array_elements_text(g.value) e(value)) select 1 from elems e left join public.chapter_memberships m on m.user_id=e.uid and m.chapter_id=_chapter and m.status='active' where m.id is null) then raise exception 'Every partner must be an active member of this chapter'; end if;
  for g in select value from jsonb_array_elements(_groups) loop
    if jsonb_array_length(g) not in(2,3) then raise exception 'Each pairing must contain two or three members'; end if;
  end loop;
  insert into public.partner_periods(chapter_id,starts_on,ends_on,confirmed) values(_chapter,_starts,_ends,false) returning id into period_id;
  for g in select value from jsonb_array_elements(_groups) loop
    insert into public.partner_pairings(chapter_id,period_id,is_active,started_at,ended_at) values(_chapter,period_id,false,_starts::timestamptz,(_ends+1)::timestamptz) returning id into pairing_id;
    insert into public.partner_pairing_members(pairing_id,user_id) select pairing_id,e.value::uuid from jsonb_array_elements_text(g) e(value);
  end loop;
  perform public.admin_audit('partner_period_drafted','partner_period',period_id,jsonb_build_object('chapter_id',_chapter,'starts_on',_starts,'ends_on',_ends));
  return period_id;
end $$;

CREATE OR REPLACE FUNCTION public.confirm_partner_period(_period uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare p public.partner_periods%rowtype;
begin
  select * into p from public.partner_periods where id=_period for update;
  if p.id is null then raise exception 'Rotation not found'; end if;
  perform public.assert_chapter_manager(p.chapter_id);
  if p.confirmed then raise exception 'This rotation is already confirmed'; end if;
  update public.partner_pairings set is_active=false,ended_at=least(ended_at,now()) where chapter_id=p.chapter_id and is_active;
  update public.partner_periods set confirmed=true where id=p.id;
  update public.partner_pairings set is_active=true where period_id=p.id;
  insert into public.notifications(user_id,category,title,body,link)
  select pm.user_id,'partner','New accountability partner','Your chapter leader confirmed a new partner rotation.','/accountability'
  from public.partner_pairing_members pm join public.partner_pairings pp on pp.id=pm.pairing_id where pp.period_id=p.id;
  perform public.admin_audit('partner_period_confirmed','partner_period',p.id,jsonb_build_object('chapter_id',p.chapter_id));
end $$;

CREATE OR REPLACE FUNCTION public.admin_set_payment(_membership uuid,_status public.payment_status,_renewal date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare m public.chapter_memberships%rowtype;
begin
  perform public.assert_admin();
  select * into m from public.chapter_memberships where id=_membership for update;
  if m.id is null then raise exception 'Membership not found'; end if;
  update public.chapter_memberships set payment_status=_status,renewal_date=_renewal where id=m.id;
  perform public.admin_audit('payment_status_updated','membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'status',_status,'renewal_date',_renewal));
end $$;

CREATE OR REPLACE FUNCTION public.admin_record_payment(_membership uuid,_amount_cents integer,_paid_on date,_method text,_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare m public.chapter_memberships%rowtype;
begin
  perform public.assert_admin();
  if _amount_cents<=0 or _paid_on is null then raise exception 'Enter a positive amount and payment date'; end if;
  select * into m from public.chapter_memberships where id=_membership;
  if m.id is null then raise exception 'Membership not found'; end if;
  insert into public.payment_records(membership_id,user_id,amount_cents,paid_on,method,note,recorded_by) values(m.id,m.user_id,_amount_cents,_paid_on,_method,_note,auth.uid());
  perform public.admin_audit('offline_payment_recorded','membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'amount_cents',_amount_cents,'paid_on',_paid_on));
end $$;

CREATE OR REPLACE FUNCTION public.mark_event_attendance(_event uuid,_user uuid,_status public.attendance_status)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare e public.events%rowtype;
begin
  select * into e from public.events where id=_event;
  if e.id is null then raise exception 'Event not found'; end if;
  perform public.assert_chapter_manager(e.chapter_id);
  insert into public.event_attendance(event_id,user_id,status,marked_by) values(_event,_user,_status,auth.uid())
  on conflict(event_id,user_id) do update set status=excluded.status,marked_by=auth.uid();
  perform public.admin_audit('attendance_marked','event',e.id,jsonb_build_object('chapter_id',e.chapter_id,'member_id',_user,'status',_status));
end $$;

CREATE OR REPLACE FUNCTION public.save_follow_up_settings(_days_without_signin integer,_missed_checkins integer,_missed_meetings integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_admin();
  if least(_days_without_signin,_missed_checkins,_missed_meetings)<1 then raise exception 'Thresholds must be at least one'; end if;
  update public.app_settings set value=jsonb_build_object('days_without_signin',_days_without_signin,'missed_checkins',_missed_checkins,'missed_meetings',_missed_meetings) where key='follow_up_thresholds';
  perform public.admin_audit('follow_up_thresholds_updated','setting',null,jsonb_build_object('days_without_signin',_days_without_signin,'missed_checkins',_missed_checkins,'missed_meetings',_missed_meetings));
end $$;

CREATE OR REPLACE FUNCTION public.add_follow_up_note(_chapter uuid,_member uuid,_date date,_outcome text,_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_chapter_manager(_chapter);
  if nullif(btrim(_note),'') is null then raise exception 'Follow-up note is required'; end if;
  insert into public.follow_up_notes(chapter_id,member_id,author_id,note_date,outcome,note) values(_chapter,_member,auth.uid(),_date,_outcome,btrim(_note));
  perform public.admin_audit('follow_up_note_added','user',_member,jsonb_build_object('chapter_id',_chapter,'note_date',_date,'outcome',_outcome));
end $$;

REVOKE ALL ON FUNCTION public.create_partner_period(uuid,date,date,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.confirm_partner_period(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_set_payment(uuid,public.payment_status,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_record_payment(uuid,integer,date,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.mark_event_attendance(uuid,uuid,public.attendance_status) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_follow_up_settings(integer,integer,integer) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.add_follow_up_note(uuid,uuid,date,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_partner_period(uuid,date,date,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_partner_period(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_payment(uuid,public.payment_status,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_record_payment(uuid,integer,date,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_event_attendance(uuid,uuid,public.attendance_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_follow_up_settings(integer,integer,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_follow_up_note(uuid,uuid,date,text,text) TO authenticated;
