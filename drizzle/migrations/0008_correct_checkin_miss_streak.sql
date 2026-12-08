CREATE OR REPLACE FUNCTION public.admin_engagement(_chapter uuid)
RETURNS TABLE(user_id uuid,meetings_attended integer,checkins_completed integer,missed_checkins_streak integer,missed_meetings_streak integer,open_action_steps integer,hot_seats_taken integer,last_sign_in_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
begin
  perform public.assert_chapter_manager(_chapter);
  return query
  select m.user_id,
    (select count(*)::integer from public.event_attendance ea join public.events e on e.id=ea.event_id where ea.user_id=m.user_id and e.chapter_id=m.chapter_id and ea.status='present'),
    (select count(distinct c.week_start)::integer from public.checkins c where c.user_id=m.user_id and c.chapter_id=m.chapter_id and c.week_start>=current_date-56),
    (select coalesce(min(n) filter(where c.id is not null),8)::integer from generate_series(0,7) n left join public.checkins c on c.user_id=m.user_id and c.chapter_id=m.chapter_id and c.week_start=date_trunc('week',current_date)::date-(n*7)),
    (with history as(select ea.status,row_number() over(order by e.starts_at desc)-1 as ord from public.event_attendance ea join public.events e on e.id=ea.event_id where ea.user_id=m.user_id and e.chapter_id=m.chapter_id and e.starts_at<now()) select coalesce(min(ord) filter(where status='present'),count(*))::integer from history),
    (select count(*)::integer from public.action_steps a where a.user_id=m.user_id and a.status='open'),
    (select count(*)::integer from public.hot_seat_requests h where h.user_id=m.user_id and h.chapter_id=m.chapter_id and h.status='completed'),
    (select u.last_sign_in_at from auth.users u where u.id=m.user_id)
  from public.chapter_memberships m where m.chapter_id=_chapter and m.status='active' order by m.user_id;
end $$;
