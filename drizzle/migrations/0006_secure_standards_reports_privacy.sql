DROP POLICY IF EXISTS "admin standards" ON public.standards_documents;
DROP POLICY IF EXISTS "reports admin update" ON public.reports;
DROP POLICY IF EXISTS "admin templates" ON public.email_templates;

CREATE OR REPLACE FUNCTION public.publish_standard(_kind public.standards_kind,_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare v integer; result uuid;
begin
  perform public.assert_admin();
  if nullif(btrim(_body),'') is null then raise exception 'Document text is required'; end if;
  select coalesce(max(version),0)+1 into v from public.standards_documents where kind=_kind;
  insert into public.standards_documents(kind,version,body) values(_kind,v,btrim(_body)) returning id into result;
  perform public.admin_audit('standard_published','standards_document',result,jsonb_build_object('kind',_kind,'version',v));
  return result;
end $$;

CREATE OR REPLACE FUNCTION public.save_email_template(_key text,_subject text,_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_admin();
  if nullif(btrim(_subject),'') is null or nullif(btrim(_body),'') is null then raise exception 'Subject and body are required'; end if;
  update public.email_templates set subject=btrim(_subject),body=btrim(_body),updated_at=now() where key=_key;
  perform public.admin_audit('email_template_updated','email_template',null,jsonb_build_object('key',_key));
end $$;

CREATE OR REPLACE FUNCTION public.admin_update_report(_report uuid,_status public.report_status,_action text,_member uuid DEFAULT null)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare r public.reports%rowtype; m_id uuid;
begin
  perform public.assert_admin();
  select * into r from public.reports where id=_report for update;
  if r.id is null then raise exception 'Report not found'; end if;
  if _action not in('none','warn','remove_content','suspend','remove') then raise exception 'Unsupported report action'; end if;
  if _action='remove_content' then
    if r.target_type<>'message' then raise exception 'Only message content can be removed from this queue'; end if;
    update public.messages set deleted_at=now(),removed_by=auth.uid() where id=r.target_id;
  elsif _action in('warn','suspend','remove') then
    if _member is null then raise exception 'Choose the member for this action'; end if;
    if _action='warn' then
      insert into public.notifications(user_id,category,title,body,link) values(_member,'standards','A warning from EPN Administrators','A report about community standards was reviewed. Contact an administrator if you need clarification.','/standards');
    else
      select id into m_id from public.chapter_memberships where user_id=_member and status<>'ended' order by started_at desc limit 1;
      if m_id is null then raise exception 'The selected member has no active membership'; end if;
      if _action='suspend' then update public.chapter_memberships set status='paused' where id=m_id;
      else perform public.admin_remove_member(m_id,'Removed after report '||r.id::text); end if;
    end if;
  end if;
  update public.reports set status=_status,action_taken=_action,resolved_by=case when _status='resolved' then auth.uid() else null end where id=r.id;
  perform public.admin_audit('report_'||_action,'report',r.id,jsonb_build_object('status',_status,'member_id',_member,'target_type',r.target_type,'target_id',r.target_id));
end $$;

CREATE OR REPLACE FUNCTION public.export_former_member_data(_user uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_admin();
  if exists(select 1 from public.chapter_memberships where user_id=_user and status='active') then raise exception 'Personal data export is available after membership ends'; end if;
  return jsonb_build_object(
    'profile',(select to_jsonb(p) from public.profiles p where p.id=_user),
    'applications',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.applications a where a.user_id=_user),
    'memberships',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from public.chapter_memberships m where m.user_id=_user),
    'payments',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from public.payment_records p where p.user_id=_user),
    'standards_acceptances',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from public.standards_acceptances s where s.user_id=_user),
    'goals',(select coalesce(jsonb_agg(to_jsonb(g)),'[]') from public.goals g where g.user_id=_user),
    'action_steps',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.action_steps a where a.user_id=_user),
    'checkins',(select coalesce(jsonb_agg(to_jsonb(c)),'[]') from public.checkins c where c.user_id=_user),
    'event_rsvps',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from public.event_rsvps e where e.user_id=_user),
    'attendance',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from public.event_attendance e where e.user_id=_user),
    'hot_seats',(select coalesce(jsonb_agg(to_jsonb(h)),'[]') from public.hot_seat_requests h where h.user_id=_user),
    'help_requests',(select coalesce(jsonb_agg(to_jsonb(h)),'[]') from public.help_requests h where h.user_id=_user),
    'messages',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from public.messages m where m.author_id=_user),
    'referrals',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.referrals r where r.giver_id=_user or r.receiver_id=_user)
  );
end $$;

CREATE OR REPLACE FUNCTION public.delete_former_member_personal_data(_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_admin();
  if exists(select 1 from public.chapter_memberships where user_id=_user and status='active') then raise exception 'End the membership before deleting personal data'; end if;
  if exists(select 1 from public.user_roles where user_id=_user and role='epn_admin') then raise exception 'Remove the administrator role before deleting personal data'; end if;
  perform public.admin_audit('personal_data_deleted','user',_user,'{}'::jsonb);
  delete from public.seat_waitlist where application_id in(select id from public.applications where user_id=_user);
  update public.industry_seats set status='open' where reserved_for_application in(select id from public.applications where user_id=_user);
  delete from public.applications where user_id=_user;
  delete from public.payment_records where user_id=_user;
  delete from public.standards_acceptances where user_id=_user;
  delete from public.notification_preferences where user_id=_user;
  delete from public.notifications where user_id=_user;
  delete from public.follow_up_notes where member_id=_user;
  delete from public.event_attendance where user_id=_user;
  delete from public.event_rsvps where user_id=_user;
  delete from public.goal_updates where user_id=_user;
  delete from public.goals where user_id=_user;
  delete from public.action_steps where user_id=_user;
  delete from public.checkins where user_id=_user;
  delete from public.help_credits where user_id=_user;
  delete from public.help_responses where user_id=_user;
  delete from public.help_requests where user_id=_user;
  delete from public.hot_seat_files where hot_seat_id in(select id from public.hot_seat_requests where user_id=_user);
  delete from public.hot_seat_requests where user_id=_user;
  delete from public.referral_notes where author_id=_user or referral_id in(select id from public.referrals where giver_id=_user or receiver_id=_user);
  delete from public.referrals where giver_id=_user or receiver_id=_user;
  delete from public.message_mentions where user_id=_user or message_id in(select id from public.messages where author_id=_user);
  delete from public.message_reactions where user_id=_user or message_id in(select id from public.messages where author_id=_user);
  delete from public.message_attachments where message_id in(select id from public.messages where author_id=_user);
  update public.messages set body='Content removed during a personal data deletion request',deleted_at=now(),removed_by=auth.uid() where author_id=_user;
  delete from public.conversation_participants where user_id=_user;
  update public.conversations set created_by=null where created_by=_user;
  delete from public.partner_pairing_members where user_id=_user;
  delete from public.chapter_leaders where user_id=_user;
  delete from public.chapter_memberships where user_id=_user;
  delete from public.reports where reporter_id=_user;
  update public.audit_log set actor_id=null where actor_id=_user;
  delete from public.user_roles where user_id=_user;
  delete from public.profiles where id=_user;
end $$;

REVOKE ALL ON FUNCTION public.publish_standard(public.standards_kind,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_email_template(text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_update_report(uuid,public.report_status,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.export_former_member_data(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.delete_former_member_personal_data(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.publish_standard(public.standards_kind,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_email_template(text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_report(uuid,public.report_status,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.export_former_member_data(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_former_member_personal_data(uuid) TO authenticated;
