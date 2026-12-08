DROP POLICY IF EXISTS "reviewers update applications" ON public.applications;
DROP POLICY IF EXISTS "reviewers decisions" ON public.application_decisions;
DROP POLICY IF EXISTS "reviewers notes" ON public.application_notes;
DROP POLICY IF EXISTS "admin manage industries" ON public.industries;
DROP POLICY IF EXISTS "leaders manage seats" ON public.industry_seats;
DROP POLICY IF EXISTS "leaders waitlist" ON public.seat_waitlist;
DROP POLICY IF EXISTS "admin manage chapters" ON public.chapters;
DROP POLICY IF EXISTS "leader update chapter" ON public.chapters;
DROP POLICY IF EXISTS "admin manage leaders" ON public.chapter_leaders;
DROP POLICY IF EXISTS "leaders manage memberships" ON public.chapter_memberships;
DROP POLICY IF EXISTS "admin manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "leaders read templates" ON public.email_templates;
DROP POLICY IF EXISTS "audit insert" ON public.audit_log;

CREATE POLICY "reviewers read decisions" ON public.application_decisions FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.applications a WHERE a.id=application_id AND public.is_chapter_leader(auth.uid(),a.chapter_id)));
CREATE POLICY "reviewers read notes" ON public.application_notes FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.applications a WHERE a.id=application_id AND public.is_chapter_leader(auth.uid(),a.chapter_id)));
CREATE POLICY "leaders read waitlist" ON public.seat_waitlist FOR SELECT TO authenticated
USING (public.is_chapter_leader(auth.uid(),chapter_id));
CREATE POLICY "leaders read templates" ON public.email_templates FOR SELECT TO authenticated
USING (public.is_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.chapter_leaders l WHERE l.user_id=auth.uid()));
CREATE POLICY "leaders read scoped audit" ON public.audit_log FOR SELECT TO authenticated
USING (public.is_admin(auth.uid()) OR (details->>'chapter_id' IS NOT NULL AND public.is_chapter_leader(auth.uid(),(details->>'chapter_id')::uuid)));

CREATE UNIQUE INDEX IF NOT EXISTS one_occupied_seat_per_member
ON public.industry_seats(member_id) WHERE status='occupied' AND member_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_seat()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
begin
  if new.status='occupied' and new.member_id is null then raise exception 'An occupied seat needs a member'; end if;
  if new.status='reserved' and (new.reserved_for_application is null or new.reserved_until is null or new.reserved_until<=now()) then raise exception 'A reserved seat needs an applicant and a future hold date'; end if;
  if new.status<>'occupied' then new.member_id:=null; new.occupied_since:=null; end if;
  if new.status<>'reserved' then new.reserved_for_application:=null; new.reserved_until:=null; end if;
  if new.status='occupied' and new.occupied_since is null then new.occupied_since:=now(); end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.protect_last_admin()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
begin
  if old.role='epn_admin' and (tg_op='DELETE' or new.role<>'epn_admin') then
    if (select count(*) from public.user_roles where role='epn_admin')<=1 then raise exception 'The last EPN Administrator cannot be removed'; end if;
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;
DROP TRIGGER IF EXISTS protect_last_admin ON public.user_roles;
CREATE TRIGGER protect_last_admin BEFORE DELETE OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.protect_last_admin();

CREATE OR REPLACE FUNCTION public.assert_admin()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
begin if not public.is_admin(auth.uid()) then raise exception 'EPN Administrator access required'; end if; end $$;
CREATE OR REPLACE FUNCTION public.assert_chapter_manager(_chapter uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
begin
  if _chapter is null then perform public.assert_admin();
  elsif not public.is_chapter_leader(auth.uid(),_chapter) then raise exception 'You do not manage this chapter'; end if;
end $$;
CREATE OR REPLACE FUNCTION public.admin_audit(_action text,_target_type text,_target_id uuid,_details jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin insert into public.audit_log(actor_id,action,target_type,target_id,details) values(auth.uid(),_action,_target_type,_target_id,_details); end $$;

CREATE OR REPLACE FUNCTION public.assign_member_to_seat(_user uuid,_chapter uuid,_industry uuid,_application uuid DEFAULT null)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare s public.industry_seats%rowtype; m_id uuid;
begin
  perform public.assert_chapter_manager(_chapter);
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
end $$;

CREATE OR REPLACE FUNCTION public.review_application(_application uuid,_decision public.application_status,_note text DEFAULT null)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare a public.applications%rowtype; p integer;
begin
  select * into a from public.applications where id=_application for update;
  if a.id is null then raise exception 'Application not found'; end if;
  perform public.assert_chapter_manager(a.chapter_id);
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
    select coalesce(max(position),0)+1 into p from public.seat_waitlist where chapter_id=a.chapter_id and industry_id=a.industry_id;
    insert into public.seat_waitlist(chapter_id,industry_id,application_id,position) values(a.chapter_id,a.industry_id,a.id,p) on conflict(application_id) do nothing;
  elsif _decision='declined' then update public.industry_seats set status='open' where reserved_for_application=a.id; end if;
  update public.applications set status=_decision,info_request=case when _decision='more_info' then _note else null end where id=a.id;
  insert into public.application_decisions(application_id,decided_by,decision,note) values(a.id,auth.uid(),_decision,_note);
  perform public.admin_audit('application_'||_decision,'application',a.id,jsonb_build_object('chapter_id',a.chapter_id,'applicant_id',a.user_id,'note',_note));
end $$;

CREATE OR REPLACE FUNCTION public.add_application_note(_application uuid,_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare a public.applications%rowtype;
begin
  if nullif(btrim(_body),'') is null then raise exception 'Note cannot be empty'; end if;
  select * into a from public.applications where id=_application;
  if a.id is null then raise exception 'Application not found'; end if;
  perform public.assert_chapter_manager(a.chapter_id);
  insert into public.application_notes(application_id,author_id,body) values(a.id,auth.uid(),btrim(_body));
  perform public.admin_audit('application_note_added','application',a.id,jsonb_build_object('chapter_id',a.chapter_id));
end $$;

CREATE OR REPLACE FUNCTION public.save_industry(_id uuid,_name text,_merged_into uuid DEFAULT null)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare result uuid; s public.industry_seats%rowtype; t public.industry_seats%rowtype;
begin
  perform public.assert_admin();
  if nullif(btrim(_name),'') is null then raise exception 'Industry name is required'; end if;
  if _merged_into is not null then
    if _id is null or _id=_merged_into then raise exception 'Choose a different destination industry'; end if;
    for s in select * from public.industry_seats where industry_id=_id for update loop
      select * into t from public.industry_seats where chapter_id=s.chapter_id and industry_id=_merged_into for update;
      if t.id is null then raise exception 'Destination seat is missing in a chapter'; end if;
      if s.status='occupied' and t.status='occupied' and s.member_id<>t.member_id then raise exception 'Both industries are occupied in a chapter; move one member before merging'; end if;
      if s.status='occupied' and t.status<>'occupied' then update public.industry_seats set status='occupied',member_id=s.member_id,occupied_since=s.occupied_since where id=t.id;
      elsif s.status='reserved' and s.reserved_until>now() and t.status='open' then update public.industry_seats set status='reserved',reserved_for_application=s.reserved_for_application,reserved_until=s.reserved_until where id=t.id; end if;
    end loop;
    update public.profiles set industry_id=_merged_into where industry_id=_id;
    update public.applications set industry_id=_merged_into where industry_id=_id;
    update public.seat_waitlist set industry_id=_merged_into where industry_id=_id;
    delete from public.industry_seats where industry_id=_id;
    update public.industries set is_active=false,merged_into=_merged_into,name=btrim(_name) where id=_id returning id into result;
  elsif _id is null then
    insert into public.industries(name) values(btrim(_name)) returning id into result;
    insert into public.industry_seats(chapter_id,industry_id) select c.id,result from public.chapters c;
  else update public.industries set name=btrim(_name) where id=_id returning id into result; end if;
  perform public.admin_audit(case when _merged_into is not null then 'industry_merged' when _id is null then 'industry_added' else 'industry_renamed' end,'industry',result,jsonb_build_object('merged_into',_merged_into));
  return result;
end $$;

CREATE OR REPLACE FUNCTION public.set_industry_seat(_seat uuid,_status public.seat_status,_application uuid DEFAULT null,_until timestamptz DEFAULT null)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare s public.industry_seats%rowtype; a public.applications%rowtype;
begin
  select * into s from public.industry_seats where id=_seat for update;
  if s.id is null then raise exception 'Seat not found'; end if;
  perform public.assert_chapter_manager(s.chapter_id);
  if _status not in('open','reserved') then raise exception 'Use approval or member assignment to occupy a seat'; end if;
  if _status='reserved' then
    select * into a from public.applications where id=_application;
    if a.id is null or a.chapter_id<>s.chapter_id or a.industry_id<>s.industry_id then raise exception 'Choose an application for this chapter and industry'; end if;
    if _until is null or _until<=now() then raise exception 'Choose a future hold date'; end if;
    if s.status='occupied' then raise exception 'Release the occupied seat before reserving it'; end if;
  end if;
  update public.industry_seats set status=_status,reserved_for_application=case when _status='reserved' then _application else null end,reserved_until=case when _status='reserved' then _until else null end where id=s.id;
  if _status='open' then
    update public.seat_waitlist set flagged=true where chapter_id=s.chapter_id and industry_id=s.industry_id;
    insert into public.notifications(user_id,category,title,body,link) select r.user_id,'admin','An industry seat opened','The next waiting applicant is ready for review.','/admin/seats' from public.user_roles r where r.role='epn_admin';
  end if;
  perform public.admin_audit(case when _status='open' then 'seat_released' else 'seat_reserved' end,'industry_seat',s.id,jsonb_build_object('chapter_id',s.chapter_id,'application_id',_application,'until',_until));
end $$;

CREATE OR REPLACE FUNCTION public.save_chapter(_id uuid,_name text,_area text,_status public.chapter_status,_schedule text,_location text,_timezone text,_capacity integer,_price_cents integer,_billing_period text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare result uuid;
begin
  if nullif(btrim(_name),'') is null or _capacity<1 or _price_cents<0 then raise exception 'Enter a name, a positive capacity, and a valid price'; end if;
  if _id is null then
    perform public.assert_admin();
    insert into public.chapters(name,area_served,status,meeting_schedule,default_location,timezone,seat_capacity,membership_price_cents,billing_period) values(btrim(_name),_area,_status,_schedule,_location,_timezone,_capacity,_price_cents,_billing_period) returning id into result;
  else
    perform public.assert_chapter_manager(_id);
    update public.chapters set name=btrim(_name),area_served=_area,status=_status,meeting_schedule=_schedule,default_location=_location,timezone=_timezone,seat_capacity=_capacity,membership_price_cents=_price_cents,billing_period=_billing_period where id=_id returning id into result;
  end if;
  perform public.admin_audit(case when _id is null then 'chapter_created' else 'chapter_updated' end,'chapter',result,jsonb_build_object('chapter_id',result));
  return result;
end $$;

CREATE OR REPLACE FUNCTION public.admin_set_role(_user uuid,_role public.app_role,_assign boolean,_chapter uuid DEFAULT null)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_admin();
  if _role not in('chapter_leader','epn_admin') then raise exception 'Only leader and administrator roles are managed here'; end if;
  if _role='chapter_leader' and _chapter is null then raise exception 'Choose a chapter for the Chapter Leader role'; end if;
  if _assign then
    insert into public.user_roles(user_id,role) values(_user,_role) on conflict do nothing;
    if _role='chapter_leader' then insert into public.user_roles(user_id,role) values(_user,'member') on conflict do nothing; insert into public.chapter_leaders(user_id,chapter_id) values(_user,_chapter) on conflict do nothing; end if;
  else
    if _role='epn_admin' and (select count(*) from public.user_roles where role='epn_admin')<=1 then raise exception 'The last EPN Administrator cannot be removed'; end if;
    if _role='chapter_leader' then delete from public.chapter_leaders where user_id=_user and chapter_id=_chapter; end if;
    if _role='epn_admin' or not exists(select 1 from public.chapter_leaders where user_id=_user) then delete from public.user_roles where user_id=_user and role=_role; end if;
  end if;
  perform public.admin_audit(case when _assign then 'role_assigned' else 'role_removed' end,'user',_user,jsonb_build_object('role',_role,'chapter_id',_chapter));
end $$;

CREATE OR REPLACE FUNCTION public.admin_assign_member(_user uuid,_chapter uuid,_industry uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare m uuid;
begin m:=public.assign_member_to_seat(_user,_chapter,_industry,null); perform public.admin_audit('member_added','membership',m,jsonb_build_object('chapter_id',_chapter,'member_id',_user)); return m; end $$;

CREATE OR REPLACE FUNCTION public.admin_move_member(_membership uuid,_to_chapter uuid,_to_industry uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare m public.chapter_memberships%rowtype; new_id uuid;
begin
  select * into m from public.chapter_memberships where id=_membership and status<>'ended' for update;
  if m.id is null then raise exception 'Active membership not found'; end if;
  perform public.assert_chapter_manager(m.chapter_id); perform public.assert_chapter_manager(_to_chapter);
  if m.chapter_id=_to_chapter then raise exception 'Choose a different chapter'; end if;
  if exists(select 1 from public.chapter_leaders where user_id=m.user_id and chapter_id=m.chapter_id) and not public.is_admin(auth.uid()) then raise exception 'An EPN Administrator must move a Chapter Leader'; end if;
  update public.seat_waitlist w set flagged=true where w.chapter_id=m.chapter_id and w.industry_id in(select industry_id from public.industry_seats where member_id=m.user_id and chapter_id=m.chapter_id);
  update public.industry_seats set status='open' where member_id=m.user_id and chapter_id=m.chapter_id;
  update public.partner_pairings set is_active=false,ended_at=now() where chapter_id=m.chapter_id and is_active and id in(select pairing_id from public.partner_pairing_members where user_id=m.user_id);
  update public.chapter_memberships set status='ended',ended_at=now(),end_reason='Moved to another chapter',payment_status='canceled' where id=m.id;
  delete from public.chapter_leaders where user_id=m.user_id and chapter_id=m.chapter_id;
  if not exists(select 1 from public.chapter_leaders where user_id=m.user_id) then delete from public.user_roles where user_id=m.user_id and role='chapter_leader'; end if;
  new_id:=public.assign_member_to_seat(m.user_id,_to_chapter,_to_industry,null);
  perform public.admin_audit('member_moved','membership',new_id,jsonb_build_object('chapter_id',_to_chapter,'from_chapter_id',m.chapter_id,'member_id',m.user_id));
  return new_id;
end $$;

CREATE OR REPLACE FUNCTION public.admin_set_membership(_membership uuid,_status public.membership_status)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare m public.chapter_memberships%rowtype;
begin
  select * into m from public.chapter_memberships where id=_membership for update;
  if m.id is null then raise exception 'Membership not found'; end if;
  perform public.assert_chapter_manager(m.chapter_id);
  if _status not in('active','paused') then raise exception 'Use Remove member to end a membership'; end if;
  update public.chapter_memberships set status=_status where id=m.id;
  perform public.admin_audit('membership_'||_status,'membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'member_id',m.user_id));
end $$;

CREATE OR REPLACE FUNCTION public.admin_remove_member(_membership uuid,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare m public.chapter_memberships%rowtype;
begin
  if nullif(btrim(_reason),'') is null then raise exception 'A removal reason is required'; end if;
  select * into m from public.chapter_memberships where id=_membership and status<>'ended' for update;
  if m.id is null then raise exception 'Active membership not found'; end if;
  perform public.assert_chapter_manager(m.chapter_id);
  if exists(select 1 from public.user_roles where user_id=m.user_id and role='epn_admin') then raise exception 'Remove the EPN Administrator role before removing this member'; end if;
  update public.chapter_memberships set status='ended',ended_at=now(),end_reason=btrim(_reason),payment_status='canceled' where id=m.id;
  update public.seat_waitlist w set flagged=true where w.chapter_id=m.chapter_id and w.industry_id in(select industry_id from public.industry_seats where member_id=m.user_id and chapter_id=m.chapter_id);
  update public.industry_seats set status='open' where member_id=m.user_id and chapter_id=m.chapter_id;
  update public.partner_pairings set is_active=false,ended_at=now() where chapter_id=m.chapter_id and is_active and id in(select pairing_id from public.partner_pairing_members where user_id=m.user_id);
  update public.conversation_participants set left_at=now() where user_id=m.user_id and left_at is null;
  delete from public.chapter_leaders where user_id=m.user_id and chapter_id=m.chapter_id;
  if not exists(select 1 from public.chapter_memberships where user_id=m.user_id and status='active') then delete from public.user_roles where user_id=m.user_id and role='member'; end if;
  if not exists(select 1 from public.chapter_leaders where user_id=m.user_id) then delete from public.user_roles where user_id=m.user_id and role='chapter_leader'; end if;
  update public.profiles set is_former_member=true where id=m.user_id;
  insert into public.notifications(user_id,category,title,body,link) select r.user_id,'admin','An industry seat opened','A member removal released a seat. Review the waiting list.','/admin/seats' from public.user_roles r where r.role='epn_admin';
  perform public.admin_audit('member_removed','membership',m.id,jsonb_build_object('chapter_id',m.chapter_id,'member_id',m.user_id,'reason',btrim(_reason),'removed_at',now()));
end $$;

REVOKE ALL ON FUNCTION public.assert_admin() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.assert_chapter_manager(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_audit(text,text,uuid,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.assign_member_to_seat(uuid,uuid,uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.review_application(uuid,public.application_status,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.add_application_note(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_industry(uuid,text,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.set_industry_seat(uuid,public.seat_status,uuid,timestamptz) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_chapter(uuid,text,text,public.chapter_status,text,text,text,integer,integer,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_set_role(uuid,public.app_role,boolean,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_assign_member(uuid,uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_move_member(uuid,uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_set_membership(uuid,public.membership_status) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_remove_member(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_application(uuid,public.application_status,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_application_note(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_industry(uuid,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_industry_seat(uuid,public.seat_status,uuid,timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_chapter(uuid,text,text,public.chapter_status,text,text,text,integer,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_role(uuid,public.app_role,boolean,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_member(uuid,uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_move_member(uuid,uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_membership(uuid,public.membership_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_member(uuid,text) TO authenticated;
