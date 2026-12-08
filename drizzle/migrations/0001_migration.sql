
do $$
declare
  ch uuid := (select id from public.chapters where name='Harlingen' limit 1);
  conv uuid := (select id from public.conversations where chapter_id=(select id from public.chapters where name='Harlingen' limit 1) and kind='chapter' limit 1);
  ids uuid[] := array['d0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000003','d0000000-0000-4000-8000-000000000004','d0000000-0000-4000-8000-000000000005','d0000000-0000-4000-8000-000000000006']::uuid[];
  names text[] := array['Demo - Maria Garza','Demo - James Whitfield','Demo - Ana Delgado','Demo - Robert Chen','Demo - Lisa Moreno','Demo - David Ortiz'];
  biz text[] := array['Garza Accounting Group','Whitfield Roofing','Delgado Family Law','Chen IT Solutions','Moreno Residential Realty','Ortiz Plumbing Co.'];
  ind text[] := array['Accounting & Tax','Roofing','Law - Family & Estate','Information Technology','Residential Real Estate','Plumbing'];
  ev uuid := gen_random_uuid();
  pr uuid := gen_random_uuid();
  ann uuid := gen_random_uuid();
  i int;
begin
  for i in 1..6 loop
    insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (ids[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo'||i||'@demo.epn.local', '', now(),
      jsonb_build_object('full_name', names[i]), '{"provider":"email","providers":["email"]}', now(), now());
    update public.profiles set business_name=biz[i], title='Owner', industry_id=(select id from public.industries where name=ind[i]),
      business_description='Demo member profile for review.', phone='(956) 555-01'||lpad(i::text,2,'0'), can_help_with='Demo: happy to share what has worked in '||ind[i]||'.',
      expertise=array[ind[i]] where id=ids[i];
    insert into public.user_roles(user_id, role) values (ids[i], 'member');
    insert into public.chapter_memberships(user_id, chapter_id, is_demo) values (ids[i], ch, true);
    update public.industry_seats set status='occupied', member_id=ids[i] where chapter_id=ch and industry_id=(select id from public.industries where name=ind[i]);
  end loop;
  insert into public.user_roles(user_id, role) values (ids[1], 'chapter_leader');
  insert into public.chapter_leaders(user_id, chapter_id, is_demo) values (ids[1], ch, true);

  insert into public.events(id, chapter_id, type, title, starts_at, ends_at, location, description, created_by, is_demo)
  values (ev, ch, 'mastermind', 'Demo - Monthly Mastermind Meeting', date_trunc('day', now()) + interval '9 days' + interval '13 hours 30 minutes',
    date_trunc('day', now()) + interval '9 days' + interval '15 hours 30 minutes', 'Demo location - Harlingen Chamber of Commerce', 'Demo meeting for review.', ids[1], true);
  insert into public.hot_seat_requests(chapter_id, user_id, title, background, question, assigned_event_id, status, is_demo)
  values (ch, ids[2], 'Demo - Hiring a second crew lead', 'Demo background.', 'How do I find and keep a reliable crew lead?', ev, 'confirmed', true);
  insert into public.help_requests(id, chapter_id, user_id, type, title, details, good_outcome, is_demo) values
    (pr, ch, ids[4], 'introduction', 'Demo - Introduction to a commercial lender', 'Demo request for review.', 'A short call with a lender who works with small IT firms.', true),
    (gen_random_uuid(), ch, ids[5], 'recommendation', 'Demo - Recommend a bookkeeping app', 'Demo request for review.', 'A tool other owners actually use.', true);
  insert into public.announcements(id, author_id, title, body, is_demo) values (ann, ids[1], 'Demo - Welcome to the Harlingen chapter', 'Demo announcement for review.', true);
  insert into public.announcement_chapters values (ann, ch);
  insert into public.messages(conversation_id, author_id, body, is_demo) values
    (conv, ids[1], 'Demo message: Welcome to the Harlingen chapter chat.', true),
    (conv, ids[3], 'Demo message: Glad to be here. Looking forward to the first meeting.', true);
  insert into public.messages(conversation_id, author_id, body, is_win, is_demo) values
    (conv, ids[6], 'Demo win: Closed our largest commercial contract this month.', true, true);
end $$;
