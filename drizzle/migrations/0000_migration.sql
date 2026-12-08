
-- ===== Enums =====
create type public.app_role as enum ('applicant','member','chapter_leader','epn_admin');
create type public.chapter_status as enum ('forming','open','full','paused');
create type public.application_status as enum ('under_review','more_info','waitlisted','approved','declined');
create type public.seat_status as enum ('open','reserved','occupied');
create type public.membership_status as enum ('active','paused','ended');
create type public.payment_status as enum ('active','past_due','canceled','paused','complimentary');
create type public.visibility as enum ('only_me','partner','chapter');
create type public.conversation_kind as enum ('chapter','direct','group','partner');
create type public.notify_level as enum ('all','mentions','muted');
create type public.goal_status as enum ('on_track','at_risk','done','dropped');
create type public.step_status as enum ('open','done','missed');
create type public.event_type as enum ('mastermind','retreat','workshop','social');
create type public.rsvp_status as enum ('going','maybe','not_going');
create type public.attendance_status as enum ('present','absent','excused');
create type public.hot_seat_status as enum ('requested','confirmed','completed','withdrawn');
create type public.help_type as enum ('challenge','introduction','recommendation');
create type public.help_status as enum ('open','in_progress','resolved');
create type public.report_status as enum ('new','reviewing','resolved');
create type public.standards_kind as enum ('confidentiality','community');
create type public.referral_status as enum ('shared','accepted','declined','contacted','in_conversation','closed','did_not_proceed');

-- ===== Core tables =====
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area_served text,
  status public.chapter_status not null default 'forming',
  meeting_schedule text,
  default_location text,
  timezone text not null default 'America/Chicago',
  seat_capacity int not null default 30,
  membership_price_cents int,
  billing_period text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.industries (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  merged_into uuid references public.industries(id),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  phone text,
  hide_phone boolean not null default false,
  hide_email boolean not null default false,
  business_name text,
  title text,
  industry_id uuid references public.industries(id),
  business_description text,
  preferred_contact text,
  website text,
  expertise text[] not null default '{}',
  current_goals text,
  can_help_with text,
  need_help_with text,
  linkedin_url text, facebook_url text, instagram_url text, x_url text, youtube_url text, tiktok_url text, other_url text,
  avatar_path text,
  is_former_member boolean not null default false,
  last_seen_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create table public.chapter_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  status public.membership_status not null default 'active',
  payment_status public.payment_status not null default 'active',
  renewal_date date,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  is_demo boolean not null default false
);
create unique index one_active_membership on public.chapter_memberships(user_id) where status <> 'ended';

create table public.chapter_leaders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  is_demo boolean not null default false,
  unique (user_id, chapter_id)
);

-- ===== Role helper functions (security definer, no recursion) =====
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_admin(_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(_uid, 'epn_admin')
$$;
create or replace function public.is_chapter_member(_uid uuid, _chapter uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chapter_memberships where user_id=_uid and chapter_id=_chapter and status='active')
$$;
create or replace function public.is_chapter_leader(_uid uuid, _chapter uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(_uid) or exists (select 1 from public.chapter_leaders where user_id=_uid and chapter_id=_chapter)
$$;
create or replace function public.can_access_chapter(_uid uuid, _chapter uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_chapter_member(_uid,_chapter) or public.is_chapter_leader(_uid,_chapter)
$$;
create or replace function public.shares_chapter(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chapter_memberships m1 join public.chapter_memberships m2 on m1.chapter_id=m2.chapter_id
    where m1.user_id=_a and m2.user_id=_b and m1.status='active' and m2.status='active')
$$;
create or replace function public.leads_member(_leader uuid, _member uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(_leader) or exists (select 1 from public.chapter_leaders l join public.chapter_memberships m on m.chapter_id=l.chapter_id
    where l.user_id=_leader and m.user_id=_member and m.status <> 'ended')
$$;

-- ===== Applications & seats =====
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  full_name text not null, email text not null, phone text, business_name text not null, website text,
  industry_id uuid references public.industries(id), industry_other text,
  city text, years_in_business int, owns_business boolean not null default false,
  chapter_id uuid references public.chapters(id),
  wants text, contributes text, referred_by text,
  confirm_active_owner boolean not null default false,
  confirm_not_mlm boolean not null default false,
  confirm_confidential boolean not null default false,
  confirm_standards boolean not null default false,
  status public.application_status not null default 'under_review',
  info_request text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.application_notes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  author_id uuid not null, body text not null, created_at timestamptz not null default now()
);
create table public.application_decisions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  decided_by uuid not null, decision public.application_status not null, note text,
  created_at timestamptz not null default now()
);
create table public.industry_seats (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  industry_id uuid not null references public.industries(id),
  status public.seat_status not null default 'open',
  member_id uuid,
  occupied_since timestamptz,
  reserved_for_application uuid references public.applications(id) on delete set null,
  reserved_until timestamptz,
  unique (chapter_id, industry_id)
);
create table public.seat_waitlist (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  industry_id uuid not null references public.industries(id),
  application_id uuid not null references public.applications(id) on delete cascade,
  position int not null,
  flagged boolean not null default false,
  created_at timestamptz not null default now(),
  unique (application_id)
);
create table public.email_templates (
  key text primary key, subject text not null, body text not null, updated_at timestamptz not null default now()
);

-- ===== Standards =====
create table public.standards_documents (
  id uuid primary key default gen_random_uuid(),
  kind public.standards_kind not null, version int not null, body text not null,
  published_at timestamptz not null default now(), unique(kind, version)
);
create table public.standards_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, document_id uuid not null references public.standards_documents(id) on delete cascade,
  accepted_at timestamptz not null default now(), unique(user_id, document_id)
);

-- ===== Messaging =====
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind public.conversation_kind not null,
  chapter_id uuid references public.chapters(id) on delete cascade,
  name text, created_by uuid, pairing_id uuid,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.conversation_participants (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null,
  notify_level public.notify_level not null default 'all',
  last_read_at timestamptz,
  left_at timestamptz,
  unique(conversation_id, user_id)
);
create or replace function public.can_read_conversation(_uid uuid, _conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations c where c.id=_conv and (
    (c.kind='chapter' and public.can_access_chapter(_uid, c.chapter_id))
    or (c.kind<>'chapter' and exists (select 1 from public.conversation_participants p where p.conversation_id=c.id and p.user_id=_uid))))
$$;
create or replace function public.can_write_conversation(_uid uuid, _conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations c where c.id=_conv and (
    (c.kind='chapter' and public.can_access_chapter(_uid, c.chapter_id))
    or (c.kind<>'chapter' and exists (select 1 from public.conversation_participants p where p.conversation_id=c.id and p.user_id=_uid and p.left_at is null))))
$$;
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  author_id uuid not null,
  body text not null default '',
  parent_id uuid references public.messages(id) on delete set null,
  is_win boolean not null default false,
  is_pinned boolean not null default false,
  edited_at timestamptz, deleted_at timestamptz, removed_by uuid,
  link_type text, link_id uuid,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.messages(conversation_id, created_at desc);
create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  storage_path text not null, file_name text not null, mime_type text, size_bytes bigint
);
create table public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null, reaction text not null, unique(message_id, user_id, reaction)
);
create table public.message_mentions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null
);
create table public.chapter_files (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  uploaded_by uuid not null, storage_path text not null, file_name text not null, mime_type text, size_bytes bigint,
  created_at timestamptz not null default now()
);

-- ===== Notifications =====
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, category text not null, title text not null, body text, link text,
  read_at timestamptz, created_at timestamptz not null default now()
);
create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, category text not null, channel text not null default 'in_app',
  unique(user_id, category)
);

-- ===== Accountability =====
create table public.partner_periods (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  starts_on date not null, ends_on date not null, confirmed boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.partner_pairings (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  period_id uuid references public.partner_periods(id) on delete set null,
  is_active boolean not null default true,
  started_at timestamptz not null default now(), ended_at timestamptz,
  is_demo boolean not null default false
);
create table public.partner_pairing_members (
  id uuid primary key default gen_random_uuid(),
  pairing_id uuid not null references public.partner_pairings(id) on delete cascade,
  user_id uuid not null, unique(pairing_id, user_id)
);
create or replace function public.in_pairing(_uid uuid, _pairing uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.partner_pairing_members where pairing_id=_pairing and user_id=_uid)
$$;
create or replace function public.is_active_partner(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.partner_pairing_members x join public.partner_pairing_members y on x.pairing_id=y.pairing_id
    join public.partner_pairings p on p.id=x.pairing_id where p.is_active and x.user_id=_a and y.user_id=_b and _a<>_b)
$$;
create or replace function public.can_view_owned(_viewer uuid, _owner uuid, _vis public.visibility)
returns boolean language sql stable security definer set search_path = public as $$
  select _viewer=_owner
    or (_vis in ('partner','chapter') and public.is_active_partner(_viewer,_owner))
    or (_vis='chapter' and public.shares_chapter(_viewer,_owner))
$$;
create table public.checkin_schedules (
  id uuid primary key default gen_random_uuid(),
  pairing_id uuid not null references public.partner_pairings(id) on delete cascade,
  proposed_by uuid not null, recurrence_day int, recurrence_time time, specific_dates timestamptz[],
  confirmed_by uuid, confirmed_at timestamptz, created_at timestamptz not null default now()
);
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, title text not null, why_it_matters text, success_measure text,
  quarter text not null, status public.goal_status not null default 'on_track',
  visibility public.visibility not null default 'partner',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.goal_updates (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null, body text not null, visibility public.visibility not null default 'partner',
  created_at timestamptz not null default now()
);
create table public.action_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, goal_id uuid references public.goals(id) on delete set null,
  title text not null, due_at timestamptz not null, status public.step_status not null default 'open',
  visibility public.visibility not null default 'partner', source text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, chapter_id uuid references public.chapters(id) on delete set null,
  week_start date not null,
  last_commitment_done boolean,
  accomplished text, next_commitment text, need_help text,
  visibility public.visibility not null default 'partner',
  is_demo boolean not null default false,
  submitted_at timestamptz not null default now(),
  unique(user_id, week_start)
);

-- ===== Events =====
create table public.events (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid references public.chapters(id) on delete cascade,
  type public.event_type not null, title text not null,
  starts_at timestamptz not null, ends_at timestamptz, timezone text not null default 'America/Chicago',
  location text, map_url text, video_url text, description text, agenda text,
  rsvp_deadline timestamptz, capacity int, series_id uuid, recurrence_rule text,
  created_by uuid, is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create or replace function public.can_view_event(_uid uuid, _event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e where e.id=_event and (
    (e.chapter_id is null and (public.is_admin(_uid) or exists (select 1 from public.chapter_memberships m where m.user_id=_uid and m.status='active') or exists(select 1 from public.chapter_leaders l where l.user_id=_uid)))
    or public.can_access_chapter(_uid, e.chapter_id)))
$$;
create table public.event_attachments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  storage_path text not null, file_name text not null
);
create table public.event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null, status public.rsvp_status not null, note text,
  updated_at timestamptz not null default now(), unique(event_id, user_id)
);
create table public.event_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null, status public.attendance_status not null, marked_by uuid,
  unique(event_id, user_id)
);

-- ===== Hot seats, requests, announcements, polls =====
create table public.hot_seat_requests (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  user_id uuid not null, title text not null, background text, already_tried text, question text,
  preferred_event_id uuid references public.events(id) on delete set null,
  assigned_event_id uuid references public.events(id) on delete set null,
  status public.hot_seat_status not null default 'requested',
  queue_position int, advice_received text, commitments_made text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.hot_seat_files (
  id uuid primary key default gen_random_uuid(),
  hot_seat_id uuid not null references public.hot_seat_requests(id) on delete cascade,
  storage_path text not null, file_name text not null
);
create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  user_id uuid not null, type public.help_type not null, title text not null, details text,
  good_outcome text, needed_by date, status public.help_status not null default 'open',
  resolved_at timestamptz, is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.help_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.help_requests(id) on delete cascade,
  user_id uuid not null, body text, is_offer boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.help_credits (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.help_requests(id) on delete cascade,
  user_id uuid not null, unique(request_id, user_id)
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null, title text not null, body text not null,
  is_network boolean not null default false, pinned boolean not null default false, expires_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.announcement_chapters (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  primary key (announcement_id, chapter_id)
);
create or replace function public.can_view_announcement(_uid uuid, _a uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.announcements a where a.id=_a and (
    public.is_admin(_uid) or a.author_id=_uid
    or (a.is_network and exists (select 1 from public.chapter_memberships m where m.user_id=_uid and m.status='active'))
    or exists (select 1 from public.announcement_chapters ac where ac.announcement_id=a.id and public.can_access_chapter(_uid, ac.chapter_id))))
$$;
create table public.announcement_attachments (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  storage_path text not null, file_name text not null
);
create table public.announcement_reads (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id uuid not null, read_at timestamptz not null default now(), primary key(announcement_id, user_id)
);
create table public.polls (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid references public.chapters(id) on delete cascade,
  announcement_id uuid references public.announcements(id) on delete cascade,
  question text not null, allow_multiple boolean not null default false, closes_at timestamptz,
  anonymous boolean not null default false, created_by uuid not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null, position int not null default 0
);
create table public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null, created_at timestamptz not null default now(), unique(option_id, user_id)
);
create or replace function public.can_view_poll(_uid uuid, _p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.polls p where p.id=_p and (
    (p.chapter_id is not null and public.can_access_chapter(_uid, p.chapter_id))
    or (p.announcement_id is not null and public.can_view_announcement(_uid, p.announcement_id))))
$$;

-- ===== Admin =====
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null, target_type text not null, target_id uuid, reason text not null,
  status public.report_status not null default 'new', action_taken text, resolved_by uuid,
  created_at timestamptz not null default now()
);
create table public.follow_up_notes (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  member_id uuid not null, author_id uuid not null, note_date date not null default current_date,
  outcome text, note text not null, created_at timestamptz not null default now()
);
create table public.app_settings (
  key text primary key, value jsonb not null
);
create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid references public.chapter_memberships(id) on delete set null,
  user_id uuid not null, amount_cents int, paid_on date not null default current_date,
  method text, note text, recorded_by uuid, created_at timestamptz not null default now()
);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid, action text not null, target_type text, target_id uuid, details jsonb,
  created_at timestamptz not null default now()
);

-- ===== Phase 2 =====
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid references public.chapters(id) on delete set null,
  giver_id uuid not null, receiver_id uuid not null, kind text not null default 'opportunity',
  summary text not null, client_name text, client_contact text, deal_value_cents bigint,
  status public.referral_status not null default 'shared',
  last_activity_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table public.referral_notes (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.referrals(id) on delete cascade,
  author_id uuid not null, body text not null, created_at timestamptz not null default now()
);
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid references public.chapters(id) on delete cascade,
  category text, title text not null, description text, kind text not null default 'document',
  storage_path text, url text, created_by uuid, created_at timestamptz not null default now()
);

-- ===== Grants =====
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ===== Policies =====
-- chapters
create policy "view own chapters" on public.chapters for select to authenticated using (public.can_access_chapter(auth.uid(), id));
create policy "admin manage chapters" on public.chapters for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "leader update chapter" on public.chapters for update to authenticated using (public.is_chapter_leader(auth.uid(), id));
-- industries: readable by any signed-in user (needed for application form)
create policy "read industries" on public.industries for select to authenticated using (true);
create policy "admin manage industries" on public.industries for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
-- profiles: own, leaders of member, admin. Chapter peers read via directory function.
create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid() or public.leads_member(auth.uid(), id));
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "admin update profiles" on public.profiles for update to authenticated using (public.is_admin(auth.uid()));
-- user_roles
create policy "read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.is_admin(auth.uid()));
create policy "admin manage roles" on public.user_roles for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
-- memberships
create policy "read memberships" on public.chapter_memberships for select to authenticated using (user_id = auth.uid() or public.can_access_chapter(auth.uid(), chapter_id));
create policy "leaders manage memberships" on public.chapter_memberships for all to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id)) with check (public.is_chapter_leader(auth.uid(), chapter_id));
-- leaders table
create policy "read leaders" on public.chapter_leaders for select to authenticated using (public.can_access_chapter(auth.uid(), chapter_id));
create policy "admin manage leaders" on public.chapter_leaders for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
-- applications
create policy "own application read" on public.applications for select to authenticated using (user_id = auth.uid() or public.is_admin(auth.uid()) or (chapter_id is not null and public.is_chapter_leader(auth.uid(), chapter_id)));
create policy "own application insert" on public.applications for insert to authenticated with check (user_id = auth.uid() and status = 'under_review');
create policy "reviewers update applications" on public.applications for update to authenticated using (public.is_admin(auth.uid()) or (chapter_id is not null and public.is_chapter_leader(auth.uid(), chapter_id)));
create policy "reviewers notes" on public.application_notes for all to authenticated
  using (exists (select 1 from public.applications a where a.id=application_id and (public.is_admin(auth.uid()) or (a.chapter_id is not null and public.is_chapter_leader(auth.uid(), a.chapter_id)))))
  with check (author_id = auth.uid());
create policy "reviewers decisions" on public.application_decisions for all to authenticated
  using (exists (select 1 from public.applications a where a.id=application_id and (public.is_admin(auth.uid()) or (a.chapter_id is not null and public.is_chapter_leader(auth.uid(), a.chapter_id)))))
  with check (decided_by = auth.uid());
-- seats
create policy "read seats" on public.industry_seats for select to authenticated using (public.can_access_chapter(auth.uid(), chapter_id));
create policy "leaders manage seats" on public.industry_seats for all to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id)) with check (public.is_chapter_leader(auth.uid(), chapter_id));
create policy "leaders waitlist" on public.seat_waitlist for all to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id)) with check (public.is_chapter_leader(auth.uid(), chapter_id));
create policy "admin templates" on public.email_templates for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "leaders read templates" on public.email_templates for select to authenticated using (exists (select 1 from public.chapter_leaders where user_id=auth.uid()));
-- standards
create policy "read standards" on public.standards_documents for select to authenticated using (true);
create policy "admin standards" on public.standards_documents for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "own acceptances" on public.standards_acceptances for select to authenticated using (user_id = auth.uid() or public.leads_member(auth.uid(), user_id));
create policy "accept standards" on public.standards_acceptances for insert to authenticated with check (user_id = auth.uid());
-- conversations
create policy "read conversations" on public.conversations for select to authenticated using (public.can_read_conversation(auth.uid(), id) or created_by = auth.uid());
create policy "create conversations" on public.conversations for insert to authenticated with check (created_by = auth.uid() and kind in ('direct','group'));
create policy "rename own group" on public.conversations for update to authenticated using (created_by = auth.uid());
create policy "read participants" on public.conversation_participants for select to authenticated using (public.can_read_conversation(auth.uid(), conversation_id));
create policy "add participants" on public.conversation_participants for insert to authenticated with check (
  exists (select 1 from public.conversations c where c.id=conversation_id and c.created_by=auth.uid())
  and (user_id = auth.uid() or public.shares_chapter(auth.uid(), user_id)));
create policy "update own participation" on public.conversation_participants for update to authenticated using (user_id = auth.uid());
-- messages
create policy "read messages" on public.messages for select to authenticated using (
  public.can_read_conversation(auth.uid(), conversation_id)
  or (public.is_admin(auth.uid()) and exists (select 1 from public.reports r where r.target_type='message' and r.target_id=messages.id)));
create policy "post messages" on public.messages for insert to authenticated with check (author_id = auth.uid() and public.can_write_conversation(auth.uid(), conversation_id));
create policy "edit own messages" on public.messages for update to authenticated using (author_id = auth.uid());
create policy "leaders moderate chapter messages" on public.messages for update to authenticated using (
  exists (select 1 from public.conversations c where c.id=conversation_id and c.kind='chapter' and public.is_chapter_leader(auth.uid(), c.chapter_id)));
create policy "attachments read" on public.message_attachments for select to authenticated using (exists (select 1 from public.messages m where m.id=message_id and public.can_read_conversation(auth.uid(), m.conversation_id)));
create policy "attachments write" on public.message_attachments for insert to authenticated with check (exists (select 1 from public.messages m where m.id=message_id and m.author_id=auth.uid()));
create policy "reactions read" on public.message_reactions for select to authenticated using (exists (select 1 from public.messages m where m.id=message_id and public.can_read_conversation(auth.uid(), m.conversation_id)));
create policy "reactions write" on public.message_reactions for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id=message_id and public.can_write_conversation(auth.uid(), m.conversation_id)));
create policy "reactions delete" on public.message_reactions for delete to authenticated using (user_id = auth.uid());
create policy "mentions read" on public.message_mentions for select to authenticated using (exists (select 1 from public.messages m where m.id=message_id and public.can_read_conversation(auth.uid(), m.conversation_id)));
create policy "mentions write" on public.message_mentions for insert to authenticated with check (exists (select 1 from public.messages m where m.id=message_id and m.author_id=auth.uid()));
create policy "chapter files read" on public.chapter_files for select to authenticated using (public.can_access_chapter(auth.uid(), chapter_id));
create policy "chapter files write" on public.chapter_files for insert to authenticated with check (uploaded_by = auth.uid() and public.can_access_chapter(auth.uid(), chapter_id));
create policy "chapter files delete" on public.chapter_files for delete to authenticated using (uploaded_by = auth.uid() or public.is_chapter_leader(auth.uid(), chapter_id));
-- notifications
create policy "own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "mark own notifications" on public.notifications for update to authenticated using (user_id = auth.uid());
create policy "own prefs" on public.notification_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- partners (leaders see pairing structure, never content)
create policy "periods read" on public.partner_periods for select to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id));
create policy "periods manage" on public.partner_periods for all to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id)) with check (public.is_chapter_leader(auth.uid(), chapter_id));
create policy "pairings read" on public.partner_pairings for select to authenticated using (public.in_pairing(auth.uid(), id) or public.is_chapter_leader(auth.uid(), chapter_id));
create policy "pairings manage" on public.partner_pairings for all to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id)) with check (public.is_chapter_leader(auth.uid(), chapter_id));
create policy "pairing members read" on public.partner_pairing_members for select to authenticated using (
  public.in_pairing(auth.uid(), pairing_id) or exists (select 1 from public.partner_pairings p where p.id=pairing_id and public.is_chapter_leader(auth.uid(), p.chapter_id)));
create policy "pairing members manage" on public.partner_pairing_members for all to authenticated using (
  exists (select 1 from public.partner_pairings p where p.id=pairing_id and public.is_chapter_leader(auth.uid(), p.chapter_id)))
  with check (exists (select 1 from public.partner_pairings p where p.id=pairing_id and public.is_chapter_leader(auth.uid(), p.chapter_id)));
create policy "schedules partners" on public.checkin_schedules for all to authenticated using (public.in_pairing(auth.uid(), pairing_id)) with check (public.in_pairing(auth.uid(), pairing_id));
-- goals / steps / checkins (owner-chosen visibility)
create policy "goals read" on public.goals for select to authenticated using (public.can_view_owned(auth.uid(), user_id, visibility));
create policy "goals own" on public.goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "goal updates read" on public.goal_updates for select to authenticated using (public.can_view_owned(auth.uid(), user_id, visibility));
create policy "goal updates own" on public.goal_updates for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "steps read" on public.action_steps for select to authenticated using (public.can_view_owned(auth.uid(), user_id, visibility));
create policy "steps own" on public.action_steps for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "checkins read" on public.checkins for select to authenticated using (public.can_view_owned(auth.uid(), user_id, visibility));
create policy "checkins own" on public.checkins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- events
create policy "events read" on public.events for select to authenticated using (public.can_view_event(auth.uid(), id));
create policy "events leaders" on public.events for all to authenticated using ((chapter_id is null and public.is_admin(auth.uid())) or (chapter_id is not null and public.is_chapter_leader(auth.uid(), chapter_id)))
  with check ((chapter_id is null and public.is_admin(auth.uid())) or (chapter_id is not null and public.is_chapter_leader(auth.uid(), chapter_id)));
create policy "event attachments read" on public.event_attachments for select to authenticated using (public.can_view_event(auth.uid(), event_id));
create policy "event attachments manage" on public.event_attachments for all to authenticated using (exists (select 1 from public.events e where e.id=event_id and ((e.chapter_id is null and public.is_admin(auth.uid())) or public.is_chapter_leader(auth.uid(), e.chapter_id))));
create policy "rsvps read" on public.event_rsvps for select to authenticated using (public.can_view_event(auth.uid(), event_id));
create policy "rsvps own" on public.event_rsvps for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_view_event(auth.uid(), event_id));
create policy "attendance read" on public.event_attendance for select to authenticated using (user_id = auth.uid() or exists (select 1 from public.events e where e.id=event_id and ((e.chapter_id is null and public.is_admin(auth.uid())) or public.is_chapter_leader(auth.uid(), e.chapter_id))));
create policy "attendance manage" on public.event_attendance for all to authenticated using (exists (select 1 from public.events e where e.id=event_id and ((e.chapter_id is null and public.is_admin(auth.uid())) or public.is_chapter_leader(auth.uid(), e.chapter_id))))
  with check (marked_by = auth.uid());
-- hot seats
create policy "hot seats read" on public.hot_seat_requests for select to authenticated using (public.can_access_chapter(auth.uid(), chapter_id));
create policy "hot seats own" on public.hot_seat_requests for insert to authenticated with check (user_id = auth.uid() and public.is_chapter_member(auth.uid(), chapter_id));
create policy "hot seats own update" on public.hot_seat_requests for update to authenticated using (user_id = auth.uid() or public.is_chapter_leader(auth.uid(), chapter_id));
create policy "hot seat files read" on public.hot_seat_files for select to authenticated using (exists (select 1 from public.hot_seat_requests h where h.id=hot_seat_id and public.can_access_chapter(auth.uid(), h.chapter_id)));
create policy "hot seat files write" on public.hot_seat_files for insert to authenticated with check (exists (select 1 from public.hot_seat_requests h where h.id=hot_seat_id and h.user_id=auth.uid()));
-- help requests
create policy "help read" on public.help_requests for select to authenticated using (public.can_access_chapter(auth.uid(), chapter_id));
create policy "help create" on public.help_requests for insert to authenticated with check (user_id = auth.uid() and public.is_chapter_member(auth.uid(), chapter_id));
create policy "help update" on public.help_requests for update to authenticated using (user_id = auth.uid() or public.is_chapter_leader(auth.uid(), chapter_id));
create policy "help responses read" on public.help_responses for select to authenticated using (exists (select 1 from public.help_requests h where h.id=request_id and public.can_access_chapter(auth.uid(), h.chapter_id)));
create policy "help responses write" on public.help_responses for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.help_requests h where h.id=request_id and public.can_access_chapter(auth.uid(), h.chapter_id)));
create policy "help credits read" on public.help_credits for select to authenticated using (exists (select 1 from public.help_requests h where h.id=request_id and public.can_access_chapter(auth.uid(), h.chapter_id)));
create policy "help credits write" on public.help_credits for insert to authenticated with check (exists (select 1 from public.help_requests h where h.id=request_id and h.user_id=auth.uid()));
-- announcements
create policy "announcements read" on public.announcements for select to authenticated using (public.can_view_announcement(auth.uid(), id));
create policy "announcements write" on public.announcements for insert to authenticated with check (author_id = auth.uid() and (public.is_admin(auth.uid()) or (not is_network and exists (select 1 from public.chapter_leaders where user_id=auth.uid()))));
create policy "announcements edit" on public.announcements for update to authenticated using (author_id = auth.uid() or public.is_admin(auth.uid()));
create policy "announcements delete" on public.announcements for delete to authenticated using (author_id = auth.uid() or public.is_admin(auth.uid()));
create policy "ann chapters read" on public.announcement_chapters for select to authenticated using (public.can_view_announcement(auth.uid(), announcement_id));
create policy "ann chapters write" on public.announcement_chapters for insert to authenticated with check (public.is_chapter_leader(auth.uid(), chapter_id));
create policy "ann attachments read" on public.announcement_attachments for select to authenticated using (public.can_view_announcement(auth.uid(), announcement_id));
create policy "ann attachments write" on public.announcement_attachments for insert to authenticated with check (exists (select 1 from public.announcements a where a.id=announcement_id and a.author_id=auth.uid()));
create policy "ann reads own" on public.announcement_reads for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "ann reads authors" on public.announcement_reads for select to authenticated using (exists (select 1 from public.announcements a where a.id=announcement_id and (a.author_id=auth.uid() or public.is_admin(auth.uid()))));
-- polls
create policy "polls read" on public.polls for select to authenticated using (public.can_view_poll(auth.uid(), id));
create policy "polls write" on public.polls for insert to authenticated with check (created_by = auth.uid() and ((chapter_id is not null and public.is_chapter_leader(auth.uid(), chapter_id)) or (announcement_id is not null and exists (select 1 from public.announcements a where a.id=announcement_id and a.author_id=auth.uid()))));
create policy "polls edit" on public.polls for update to authenticated using (created_by = auth.uid());
create policy "poll options read" on public.poll_options for select to authenticated using (public.can_view_poll(auth.uid(), poll_id));
create policy "poll options write" on public.poll_options for insert to authenticated with check (exists (select 1 from public.polls p where p.id=poll_id and p.created_by=auth.uid()));
create policy "poll votes own" on public.poll_votes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_view_poll(auth.uid(), poll_id));
-- reports: reporter inserts; only admins read
create policy "reports create" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "reports admin" on public.reports for select to authenticated using (public.is_admin(auth.uid()));
create policy "reports admin update" on public.reports for update to authenticated using (public.is_admin(auth.uid()));
-- follow-ups, settings, payments, audit
create policy "follow ups leaders" on public.follow_up_notes for all to authenticated using (public.is_chapter_leader(auth.uid(), chapter_id)) with check (author_id = auth.uid() and public.is_chapter_leader(auth.uid(), chapter_id));
create policy "settings read" on public.app_settings for select to authenticated using (true);
create policy "settings admin" on public.app_settings for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "payments read" on public.payment_records for select to authenticated using (user_id = auth.uid() or public.is_admin(auth.uid()));
create policy "payments admin" on public.payment_records for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "audit admin" on public.audit_log for select to authenticated using (public.is_admin(auth.uid()));
create policy "audit insert" on public.audit_log for insert to authenticated with check (actor_id = auth.uid());
-- phase 2
create policy "referrals parties" on public.referrals for all to authenticated using (giver_id = auth.uid() or receiver_id = auth.uid()) with check (giver_id = auth.uid() or receiver_id = auth.uid());
create policy "referral notes parties" on public.referral_notes for all to authenticated using (exists (select 1 from public.referrals r where r.id=referral_id and (r.giver_id=auth.uid() or r.receiver_id=auth.uid()))) with check (author_id = auth.uid());
create policy "resources read" on public.resources for select to authenticated using ((chapter_id is null and exists (select 1 from public.chapter_memberships m where m.user_id=auth.uid() and m.status='active')) or public.can_access_chapter(auth.uid(), chapter_id) or public.is_admin(auth.uid()));
create policy "resources manage" on public.resources for all to authenticated using ((chapter_id is null and public.is_admin(auth.uid())) or public.is_chapter_leader(auth.uid(), chapter_id)) with check ((chapter_id is null and public.is_admin(auth.uid())) or public.is_chapter_leader(auth.uid(), chapter_id));

-- ===== Seat rules: reserved seat blocks other occupants =====
create or replace function public.validate_seat() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'occupied' and new.member_id is null then raise exception 'An occupied seat needs a member'; end if;
  if new.status = 'reserved' and (new.reserved_until is null or new.reserved_until < now()) and tg_op='INSERT' then
    raise exception 'A reserved seat needs a future hold date';
  end if;
  if new.status <> 'occupied' then new.member_id := null; new.occupied_since := null; end if;
  if new.status = 'occupied' and new.occupied_since is null then new.occupied_since := now(); end if;
  return new;
end $$;
create trigger seats_validate before insert or update on public.industry_seats for each row execute function public.validate_seat();

-- ===== Chapter creation side effects: chat + seat map =====
create or replace function public.on_chapter_created() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.conversations(kind, chapter_id, name, is_demo) values ('chapter', new.id, new.name || ' Chapter Chat', new.is_demo);
  insert into public.industry_seats(chapter_id, industry_id) select new.id, i.id from public.industries i where i.is_active;
  return new;
end $$;
create trigger chapter_created after insert on public.chapters for each row execute function public.on_chapter_created();

-- ===== New user: profile + applicant role (+ first admin) =====
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, full_name, is_demo)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.email like '%@demo.epn.local', false));
  if lower(new.email) = 'success@entrepreneurpowernetwork.com' then
    insert into public.user_roles(user_id, role) values (new.id, 'epn_admin'), (new.id, 'member');
  elsif new.email not like '%@demo.epn.local' then
    insert into public.user_roles(user_id, role) values (new.id, 'applicant');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger applications_touch before update on public.applications for each row execute function public.touch_updated_at();

-- ===== Directory function: same-chapter members, honoring hidden contact details =====
create or replace function public.chapter_directory(_chapter uuid)
returns table (id uuid, full_name text, business_name text, title text, industry text, avatar_path text,
  email text, phone text, expertise text[], can_help_with text, is_leader boolean, is_former_member boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.business_name, p.title, i.name, p.avatar_path,
    case when p.hide_email and p.id<>auth.uid() then null else p.email end,
    case when p.hide_phone and p.id<>auth.uid() then null else p.phone end,
    p.expertise, p.can_help_with,
    exists (select 1 from public.chapter_leaders l where l.user_id=p.id and l.chapter_id=_chapter),
    p.is_former_member
  from public.chapter_memberships m join public.profiles p on p.id=m.user_id
  left join public.industries i on i.id=p.industry_id
  where m.chapter_id=_chapter and m.status='active' and public.can_access_chapter(auth.uid(), _chapter)
  order by p.full_name
$$;

-- ===== Remove demo data (admin only) =====
create or replace function public.remove_demo_data() returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Only EPN Administrators can remove demo data'; end if;
  delete from public.messages where is_demo;
  delete from public.help_requests where is_demo;
  delete from public.hot_seat_requests where is_demo;
  delete from public.polls where is_demo;
  delete from public.announcements where is_demo;
  delete from public.events where is_demo;
  delete from public.checkins where is_demo;
  delete from public.action_steps where is_demo;
  delete from public.goals where is_demo;
  delete from public.partner_pairings where is_demo;
  delete from public.applications where is_demo;
  update public.industry_seats set status='open' where member_id in (select id from public.profiles where is_demo);
  delete from public.chapter_leaders where is_demo;
  delete from public.chapter_memberships where is_demo;
  delete from public.conversations where is_demo and kind <> 'chapter';
  delete from auth.users where email like '%@demo.epn.local';
  insert into public.audit_log(actor_id, action, target_type) values (auth.uid(), 'remove_demo_data', 'system');
end $$;
revoke execute on function public.remove_demo_data() from public, anon;
grant execute on function public.remove_demo_data() to authenticated;

-- ===== Seed: industries, chapter, standards, templates, settings =====
insert into public.industries(name) values
 ('Accounting & Tax'),('Architecture'),('Auto Repair'),('Banking'),('Chiropractic'),('Cleaning & Janitorial'),
 ('Commercial Real Estate'),('Construction & Contracting'),('Dental'),('Digital Marketing'),('Electrical'),
 ('Financial Planning'),('Fitness & Wellness'),('Graphic Design & Printing'),('Health Insurance'),('HVAC'),
 ('Information Technology'),('Landscaping'),('Law - Business'),('Law - Family & Estate'),('Mortgage Lending'),
 ('Photography & Video'),('Plumbing'),('Property & Casualty Insurance'),('Property Management'),
 ('Residential Real Estate'),('Restaurant & Catering'),('Roofing'),('Staffing & Recruiting'),('Title & Escrow');

insert into public.chapters(name, area_served, status, meeting_schedule, default_location, timezone, seat_capacity)
values ('Harlingen', 'Harlingen and the Rio Grande Valley', 'forming', 'Second Tuesday of each month, 7:30 AM', 'To be announced', 'America/Chicago', 30);

insert into public.standards_documents(kind, version, body) values
 ('confidentiality', 1, 'What is shared in the Inner Circle stays in the Inner Circle. Do not share another member''s business information, challenges, or numbers outside your chapter without their permission.'),
 ('community', 1, 'Show up prepared. Bring real challenges, not polished updates. Give direct, respectful advice. Follow through on what you commit to, and report back. No selling to members inside chapter discussions. Treat every member''s time and trust as valuable.');

insert into public.email_templates(key, subject, body) values
 ('application_approved','Welcome to the EPN Inner Circle','Your application has been approved. Sign in to accept the confidentiality agreement and complete your profile.'),
 ('application_waitlisted','Your EPN Inner Circle application','The industry seat you applied for in this chapter is currently held. You are on the waiting list and we will contact you when it opens.'),
 ('application_declined','Your EPN Inner Circle application','Thank you for applying. We are not able to offer membership at this time.'),
 ('application_more_info','More information needed for your application','We need a little more information to review your application. Sign in to see the request.');

insert into public.app_settings(key, value) values
 ('follow_up_thresholds', '{"missed_checkins":2,"missed_meetings":2,"days_without_signin":14}'),
 ('grace_period_days', '7');
