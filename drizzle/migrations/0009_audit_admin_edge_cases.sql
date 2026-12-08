CREATE OR REPLACE FUNCTION public.review_application(_application uuid,_decision public.application_status,_note text DEFAULT null)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare a public.applications%rowtype; p integer;
begin
  select * into a from public.applications where id=_application for update;
  if a.id is null then raise exception 'Application not found'; end if;
  perform public.assert_chapter_manager(a.chapter_id);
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
      if s.status='occupied' and t.status<>'occupied' then
        update public.industry_seats set status='open' where id=s.id;
        update public.industry_seats set status='occupied',member_id=s.member_id,occupied_since=s.occupied_since where id=t.id;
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
  update public.conversation_participants set left_at=now() where user_id=m.user_id and left_at is null and conversation_id in(select id from public.conversations where chapter_id=m.chapter_id);
  update public.chapter_memberships set status='ended',ended_at=now(),end_reason='Moved to another chapter',payment_status='canceled' where id=m.id;
  delete from public.chapter_leaders where user_id=m.user_id and chapter_id=m.chapter_id;
  if not exists(select 1 from public.chapter_leaders where user_id=m.user_id) then delete from public.user_roles where user_id=m.user_id and role='chapter_leader'; end if;
  new_id:=public.assign_member_to_seat(m.user_id,_to_chapter,_to_industry,null);
  perform public.admin_audit('member_moved','membership',new_id,jsonb_build_object('chapter_id',_to_chapter,'from_chapter_id',m.chapter_id,'member_id',m.user_id));
  return new_id;
end $$;

CREATE OR REPLACE FUNCTION public.admin_set_role(_user uuid,_role public.app_role,_assign boolean,_chapter uuid DEFAULT null)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_admin();
  if _role not in('chapter_leader','epn_admin') then raise exception 'Only leader and administrator roles are managed here'; end if;
  if _role='chapter_leader' and _chapter is null then raise exception 'Choose a chapter for the Chapter Leader role'; end if;
  if _assign then
    if _role='chapter_leader' and not exists(select 1 from public.chapter_memberships where user_id=_user and chapter_id=_chapter and status='active') then raise exception 'A Chapter Leader must be an active member of this chapter'; end if;
    insert into public.user_roles(user_id,role) values(_user,_role) on conflict do nothing;
    if _role='chapter_leader' then insert into public.user_roles(user_id,role) values(_user,'member') on conflict do nothing; insert into public.chapter_leaders(user_id,chapter_id) values(_user,_chapter) on conflict do nothing; end if;
  else
    if _role='epn_admin' and (select count(*) from public.user_roles where role='epn_admin')<=1 then raise exception 'The last EPN Administrator cannot be removed'; end if;
    if _role='chapter_leader' then delete from public.chapter_leaders where user_id=_user and chapter_id=_chapter; end if;
    if _role='epn_admin' or not exists(select 1 from public.chapter_leaders where user_id=_user) then delete from public.user_roles where user_id=_user and role=_role; end if;
  end if;
  perform public.admin_audit(case when _assign then 'role_assigned' else 'role_removed' end,'user',_user,jsonb_build_object('role',_role,'chapter_id',_chapter));
end $$;
