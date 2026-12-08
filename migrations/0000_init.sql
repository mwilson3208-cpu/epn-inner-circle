CREATE TABLE `action_steps` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`goal_id` varchar(36),
	`title` varchar(255) NOT NULL,
	`due_at` datetime(3) NOT NULL,
	`status` enum('open','done','missed') NOT NULL DEFAULT 'open',
	`visibility` enum('only_me','partner','chapter') NOT NULL DEFAULT 'partner',
	`source` varchar(64),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `action_steps_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `announcement_attachments` (
	`id` varchar(36) NOT NULL,
	`announcement_id` varchar(36) NOT NULL,
	`storage_path` text NOT NULL,
	`file_name` varchar(255) NOT NULL,
	CONSTRAINT `announcement_attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `announcement_chapters` (
	`announcement_id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	CONSTRAINT `announcement_chapters_announcement_id_chapter_id_pk` PRIMARY KEY(`announcement_id`,`chapter_id`)
);
--> statement-breakpoint
CREATE TABLE `announcement_reads` (
	`announcement_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`read_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `announcement_reads_announcement_id_user_id_pk` PRIMARY KEY(`announcement_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `announcements` (
	`id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`is_network` boolean NOT NULL DEFAULT false,
	`pinned` boolean NOT NULL DEFAULT false,
	`expires_at` datetime(3),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `announcements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`key` varchar(128) NOT NULL,
	`value` json NOT NULL,
	CONSTRAINT `app_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `application_decisions` (
	`id` varchar(36) NOT NULL,
	`application_id` varchar(36) NOT NULL,
	`decided_by` varchar(36) NOT NULL,
	`decision` enum('under_review','more_info','waitlisted','approved','declined') NOT NULL,
	`note` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `application_decisions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `application_notes` (
	`id` varchar(36) NOT NULL,
	`application_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`body` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `application_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `applications` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`full_name` varchar(255) NOT NULL,
	`email` varchar(255) NOT NULL,
	`phone` varchar(64),
	`business_name` varchar(255) NOT NULL,
	`website` text,
	`industry_id` varchar(36),
	`industry_other` varchar(255),
	`city` varchar(255),
	`years_in_business` int,
	`owns_business` boolean NOT NULL DEFAULT false,
	`chapter_id` varchar(36),
	`wants` text,
	`contributes` text,
	`referred_by` varchar(255),
	`confirm_active_owner` boolean NOT NULL DEFAULT false,
	`confirm_not_mlm` boolean NOT NULL DEFAULT false,
	`confirm_confidential` boolean NOT NULL DEFAULT false,
	`confirm_standards` boolean NOT NULL DEFAULT false,
	`status` enum('under_review','more_info','waitlisted','approved','declined') NOT NULL DEFAULT 'under_review',
	`info_request` text,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `applications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` varchar(36) NOT NULL,
	`actor_id` varchar(36),
	`action` varchar(128) NOT NULL,
	`target_type` varchar(64),
	`target_id` varchar(64),
	`details` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `auth_attempts` (
	`id` varchar(36) NOT NULL,
	`kind` varchar(32) NOT NULL,
	`key` varchar(255) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `auth_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chapter_files` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`uploaded_by` varchar(36) NOT NULL,
	`storage_path` text NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`mime_type` varchar(128),
	`size_bytes` bigint,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `chapter_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chapter_leaders` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`is_demo` boolean NOT NULL DEFAULT false,
	CONSTRAINT `chapter_leaders_id` PRIMARY KEY(`id`),
	CONSTRAINT `chapter_leaders_user_chapter` UNIQUE(`user_id`,`chapter_id`)
);
--> statement-breakpoint
CREATE TABLE `chapter_memberships` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`status` enum('active','paused','ended') NOT NULL DEFAULT 'active',
	`payment_status` enum('active','past_due','canceled','paused','complimentary') NOT NULL DEFAULT 'active',
	`renewal_date` date,
	`started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`ended_at` datetime(3),
	`end_reason` text,
	`is_demo` boolean NOT NULL DEFAULT false,
	`open_user_key` varchar(36) GENERATED ALWAYS AS ((case when `status` <> 'ended' then `user_id` else null end)) STORED,
	CONSTRAINT `chapter_memberships_id` PRIMARY KEY(`id`),
	CONSTRAINT `one_active_membership` UNIQUE(`open_user_key`)
);
--> statement-breakpoint
CREATE TABLE `chapters` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`area_served` text,
	`status` enum('forming','open','full','paused') NOT NULL DEFAULT 'forming',
	`meeting_schedule` text,
	`default_location` text,
	`timezone` varchar(64) NOT NULL DEFAULT 'America/Chicago',
	`seat_capacity` int NOT NULL DEFAULT 30,
	`membership_price_cents` int,
	`billing_period` varchar(64),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `chapters_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `checkin_schedules` (
	`id` varchar(36) NOT NULL,
	`pairing_id` varchar(36) NOT NULL,
	`proposed_by` varchar(36) NOT NULL,
	`recurrence_day` int,
	`recurrence_time` time,
	`specific_dates` json,
	`confirmed_by` varchar(36),
	`confirmed_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `checkin_schedules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `checkins` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`chapter_id` varchar(36),
	`week_start` date NOT NULL,
	`last_commitment_done` boolean,
	`accomplished` text,
	`next_commitment` text,
	`need_help` text,
	`visibility` enum('only_me','partner','chapter') NOT NULL DEFAULT 'partner',
	`is_demo` boolean NOT NULL DEFAULT false,
	`submitted_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `checkins_id` PRIMARY KEY(`id`),
	CONSTRAINT `checkins_user_week` UNIQUE(`user_id`,`week_start`)
);
--> statement-breakpoint
CREATE TABLE `conversation_participants` (
	`id` varchar(36) NOT NULL,
	`conversation_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`notify_level` enum('all','mentions','muted') NOT NULL DEFAULT 'all',
	`last_read_at` datetime(3),
	`left_at` datetime(3),
	CONSTRAINT `conversation_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `conversation_participants_conv_user` UNIQUE(`conversation_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `conversations` (
	`id` varchar(36) NOT NULL,
	`kind` enum('chapter','direct','group','partner') NOT NULL,
	`chapter_id` varchar(36),
	`name` varchar(255),
	`created_by` varchar(36),
	`pairing_id` varchar(36),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `conversations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_templates` (
	`key` varchar(128) NOT NULL,
	`subject` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `email_templates_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `event_attachments` (
	`id` varchar(36) NOT NULL,
	`event_id` varchar(36) NOT NULL,
	`storage_path` text NOT NULL,
	`file_name` varchar(255) NOT NULL,
	CONSTRAINT `event_attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `event_attendance` (
	`id` varchar(36) NOT NULL,
	`event_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`status` enum('present','absent','excused') NOT NULL,
	`marked_by` varchar(36),
	CONSTRAINT `event_attendance_id` PRIMARY KEY(`id`),
	CONSTRAINT `event_attendance_unique` UNIQUE(`event_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `event_rsvps` (
	`id` varchar(36) NOT NULL,
	`event_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`status` enum('going','maybe','not_going') NOT NULL,
	`note` text,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `event_rsvps_id` PRIMARY KEY(`id`),
	CONSTRAINT `event_rsvps_unique` UNIQUE(`event_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36),
	`type` enum('mastermind','retreat','workshop','social') NOT NULL,
	`title` varchar(255) NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3),
	`timezone` varchar(64) NOT NULL DEFAULT 'America/Chicago',
	`location` text,
	`map_url` text,
	`video_url` text,
	`description` text,
	`agenda` text,
	`rsvp_deadline` datetime(3),
	`capacity` int,
	`series_id` varchar(36),
	`recurrence_rule` text,
	`created_by` varchar(36),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `follow_up_notes` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`note_date` date NOT NULL,
	`outcome` text,
	`note` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `follow_up_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `goal_updates` (
	`id` varchar(36) NOT NULL,
	`goal_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`body` text NOT NULL,
	`visibility` enum('only_me','partner','chapter') NOT NULL DEFAULT 'partner',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `goal_updates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `goals` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`why_it_matters` text,
	`success_measure` text,
	`quarter` varchar(16) NOT NULL,
	`status` enum('on_track','at_risk','done','dropped') NOT NULL DEFAULT 'on_track',
	`visibility` enum('only_me','partner','chapter') NOT NULL DEFAULT 'partner',
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `goals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `help_credits` (
	`id` varchar(36) NOT NULL,
	`request_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	CONSTRAINT `help_credits_id` PRIMARY KEY(`id`),
	CONSTRAINT `help_credits_unique` UNIQUE(`request_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `help_requests` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`type` enum('challenge','introduction','recommendation') NOT NULL,
	`title` varchar(255) NOT NULL,
	`details` text,
	`good_outcome` text,
	`needed_by` date,
	`status` enum('open','in_progress','resolved') NOT NULL DEFAULT 'open',
	`resolved_at` datetime(3),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `help_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `help_responses` (
	`id` varchar(36) NOT NULL,
	`request_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`body` text,
	`is_offer` boolean NOT NULL DEFAULT false,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `help_responses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hot_seat_files` (
	`id` varchar(36) NOT NULL,
	`hot_seat_id` varchar(36) NOT NULL,
	`storage_path` text NOT NULL,
	`file_name` varchar(255) NOT NULL,
	CONSTRAINT `hot_seat_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hot_seat_requests` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`background` text,
	`already_tried` text,
	`question` text,
	`preferred_event_id` varchar(36),
	`assigned_event_id` varchar(36),
	`status` enum('requested','confirmed','completed','withdrawn') NOT NULL DEFAULT 'requested',
	`queue_position` int,
	`advice_received` text,
	`commitments_made` text,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `hot_seat_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `industries` (
	`id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`merged_into` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `industries_id` PRIMARY KEY(`id`),
	CONSTRAINT `industries_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `industry_seats` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`industry_id` varchar(36) NOT NULL,
	`status` enum('open','reserved','occupied') NOT NULL DEFAULT 'open',
	`member_id` varchar(36),
	`occupied_since` datetime(3),
	`reserved_for_application` varchar(36),
	`reserved_until` datetime(3),
	CONSTRAINT `industry_seats_id` PRIMARY KEY(`id`),
	CONSTRAINT `industry_seats_chapter_industry` UNIQUE(`chapter_id`,`industry_id`),
	CONSTRAINT `one_occupied_seat_per_member` UNIQUE(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `message_attachments` (
	`id` varchar(36) NOT NULL,
	`message_id` varchar(36) NOT NULL,
	`storage_path` text NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`mime_type` varchar(128),
	`size_bytes` bigint,
	CONSTRAINT `message_attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `message_mentions` (
	`id` varchar(36) NOT NULL,
	`message_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	CONSTRAINT `message_mentions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `message_reactions` (
	`id` varchar(36) NOT NULL,
	`message_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`reaction` varchar(32) NOT NULL,
	CONSTRAINT `message_reactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `message_reactions_unique` UNIQUE(`message_id`,`user_id`,`reaction`)
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` varchar(36) NOT NULL,
	`conversation_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`body` text NOT NULL,
	`parent_id` varchar(36),
	`is_win` boolean NOT NULL DEFAULT false,
	`is_pinned` boolean NOT NULL DEFAULT false,
	`edited_at` datetime(3),
	`deleted_at` datetime(3),
	`removed_by` varchar(36),
	`link_type` varchar(64),
	`link_id` varchar(36),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`category` varchar(64) NOT NULL,
	`channel` varchar(32) NOT NULL DEFAULT 'in_app',
	CONSTRAINT `notification_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_preferences_user_cat` UNIQUE(`user_id`,`category`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`category` varchar(64) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text,
	`link` text,
	`read_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `partner_pairing_members` (
	`id` varchar(36) NOT NULL,
	`pairing_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	CONSTRAINT `partner_pairing_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `partner_pairing_members_unique` UNIQUE(`pairing_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `partner_pairings` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`period_id` varchar(36),
	`is_active` boolean NOT NULL DEFAULT true,
	`started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`ended_at` datetime(3),
	`is_demo` boolean NOT NULL DEFAULT false,
	CONSTRAINT `partner_pairings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `partner_periods` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`starts_on` date NOT NULL,
	`ends_on` date NOT NULL,
	`confirmed` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `partner_periods_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `password_resets` (
	`id` char(64) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `password_resets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payment_records` (
	`id` varchar(36) NOT NULL,
	`membership_id` varchar(36),
	`user_id` varchar(36) NOT NULL,
	`amount_cents` int,
	`paid_on` date NOT NULL,
	`method` varchar(64),
	`note` text,
	`recorded_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `payment_records_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `poll_options` (
	`id` varchar(36) NOT NULL,
	`poll_id` varchar(36) NOT NULL,
	`label` varchar(255) NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	CONSTRAINT `poll_options_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `poll_votes` (
	`id` varchar(36) NOT NULL,
	`poll_id` varchar(36) NOT NULL,
	`option_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `poll_votes_id` PRIMARY KEY(`id`),
	CONSTRAINT `poll_votes_unique` UNIQUE(`option_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `polls` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36),
	`announcement_id` varchar(36),
	`question` text NOT NULL,
	`allow_multiple` boolean NOT NULL DEFAULT false,
	`closes_at` datetime(3),
	`anonymous` boolean NOT NULL DEFAULT false,
	`created_by` varchar(36) NOT NULL,
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `polls_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` varchar(36) NOT NULL,
	`full_name` varchar(255),
	`email` varchar(255),
	`phone` varchar(64),
	`hide_phone` boolean NOT NULL DEFAULT false,
	`hide_email` boolean NOT NULL DEFAULT false,
	`business_name` varchar(255),
	`title` varchar(255),
	`industry_id` varchar(36),
	`business_description` text,
	`preferred_contact` varchar(255),
	`website` text,
	`expertise` json NOT NULL DEFAULT ('[]'),
	`current_goals` text,
	`can_help_with` text,
	`need_help_with` text,
	`linkedin_url` text,
	`facebook_url` text,
	`instagram_url` text,
	`x_url` text,
	`youtube_url` text,
	`tiktok_url` text,
	`other_url` text,
	`avatar_path` text,
	`is_former_member` boolean NOT NULL DEFAULT false,
	`last_seen_at` datetime(3),
	`is_demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `profiles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `referral_notes` (
	`id` varchar(36) NOT NULL,
	`referral_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`body` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `referral_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `referrals` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36),
	`giver_id` varchar(36) NOT NULL,
	`receiver_id` varchar(36) NOT NULL,
	`kind` varchar(64) NOT NULL DEFAULT 'opportunity',
	`summary` text NOT NULL,
	`client_name` varchar(255),
	`client_contact` varchar(255),
	`deal_value_cents` bigint,
	`status` enum('shared','accepted','declined','contacted','in_conversation','closed','did_not_proceed') NOT NULL DEFAULT 'shared',
	`last_activity_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `referrals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` varchar(36) NOT NULL,
	`reporter_id` varchar(36) NOT NULL,
	`target_type` varchar(64) NOT NULL,
	`target_id` varchar(36),
	`reason` text NOT NULL,
	`status` enum('new','reviewing','resolved') NOT NULL DEFAULT 'new',
	`action_taken` text,
	`resolved_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `resources` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36),
	`category` varchar(128),
	`title` varchar(255) NOT NULL,
	`description` text,
	`kind` varchar(64) NOT NULL DEFAULT 'document',
	`storage_path` text,
	`url` text,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `resources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `seat_waitlist` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`industry_id` varchar(36) NOT NULL,
	`application_id` varchar(36) NOT NULL,
	`position` int NOT NULL,
	`flagged` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `seat_waitlist_id` PRIMARY KEY(`id`),
	CONSTRAINT `seat_waitlist_application_id_unique` UNIQUE(`application_id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` char(64) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `standards_acceptances` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`document_id` varchar(36) NOT NULL,
	`accepted_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `standards_acceptances_id` PRIMARY KEY(`id`),
	CONSTRAINT `standards_acceptances_user_doc` UNIQUE(`user_id`,`document_id`)
);
--> statement-breakpoint
CREATE TABLE `standards_documents` (
	`id` varchar(36) NOT NULL,
	`kind` enum('confidentiality','community') NOT NULL,
	`version` int NOT NULL,
	`body` text NOT NULL,
	`published_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `standards_documents_id` PRIMARY KEY(`id`),
	CONSTRAINT `standards_kind_version` UNIQUE(`kind`,`version`)
);
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`role` enum('applicant','member','chapter_leader','epn_admin') NOT NULL,
	CONSTRAINT `user_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_roles_user_role` UNIQUE(`user_id`,`role`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`full_name` varchar(255) NOT NULL DEFAULT '',
	`must_reset_password` boolean NOT NULL DEFAULT false,
	`last_sign_in_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `action_steps` ADD CONSTRAINT `action_steps_goal_id_goals_id_fk` FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `announcement_attachments` ADD CONSTRAINT `announcement_attachments_announcement_id_announcements_id_fk` FOREIGN KEY (`announcement_id`) REFERENCES `announcements`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `announcement_chapters` ADD CONSTRAINT `announcement_chapters_announcement_id_announcements_id_fk` FOREIGN KEY (`announcement_id`) REFERENCES `announcements`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `announcement_chapters` ADD CONSTRAINT `announcement_chapters_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `announcement_reads` ADD CONSTRAINT `announcement_reads_announcement_id_announcements_id_fk` FOREIGN KEY (`announcement_id`) REFERENCES `announcements`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `application_decisions` ADD CONSTRAINT `application_decisions_application_id_applications_id_fk` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `application_notes` ADD CONSTRAINT `application_notes_application_id_applications_id_fk` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_industry_id_industries_id_fk` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapter_files` ADD CONSTRAINT `chapter_files_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapter_leaders` ADD CONSTRAINT `chapter_leaders_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapter_memberships` ADD CONSTRAINT `chapter_memberships_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `checkin_schedules` ADD CONSTRAINT `checkin_schedules_pairing_id_partner_pairings_id_fk` FOREIGN KEY (`pairing_id`) REFERENCES `partner_pairings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `checkins` ADD CONSTRAINT `checkins_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `conversation_participants` ADD CONSTRAINT `conversation_participants_conversation_id_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_attachments` ADD CONSTRAINT `event_attachments_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_attendance` ADD CONSTRAINT `event_attendance_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_rsvps` ADD CONSTRAINT `event_rsvps_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `events` ADD CONSTRAINT `events_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `follow_up_notes` ADD CONSTRAINT `follow_up_notes_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `goal_updates` ADD CONSTRAINT `goal_updates_goal_id_goals_id_fk` FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `help_credits` ADD CONSTRAINT `help_credits_request_id_help_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `help_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `help_requests` ADD CONSTRAINT `help_requests_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `help_responses` ADD CONSTRAINT `help_responses_request_id_help_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `help_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hot_seat_files` ADD CONSTRAINT `hot_seat_files_hot_seat_id_hot_seat_requests_id_fk` FOREIGN KEY (`hot_seat_id`) REFERENCES `hot_seat_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hot_seat_requests` ADD CONSTRAINT `hot_seat_requests_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hot_seat_requests` ADD CONSTRAINT `hot_seat_requests_preferred_event_id_events_id_fk` FOREIGN KEY (`preferred_event_id`) REFERENCES `events`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `hot_seat_requests` ADD CONSTRAINT `hot_seat_requests_assigned_event_id_events_id_fk` FOREIGN KEY (`assigned_event_id`) REFERENCES `events`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `industry_seats` ADD CONSTRAINT `industry_seats_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `industry_seats` ADD CONSTRAINT `industry_seats_industry_id_industries_id_fk` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `industry_seats` ADD CONSTRAINT `industry_seats_reserved_for_application_applications_id_fk` FOREIGN KEY (`reserved_for_application`) REFERENCES `applications`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `message_attachments` ADD CONSTRAINT `message_attachments_message_id_messages_id_fk` FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `message_mentions` ADD CONSTRAINT `message_mentions_message_id_messages_id_fk` FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `message_reactions` ADD CONSTRAINT `message_reactions_message_id_messages_id_fk` FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `messages` ADD CONSTRAINT `messages_conversation_id_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `partner_pairing_members` ADD CONSTRAINT `partner_pairing_members_pairing_id_partner_pairings_id_fk` FOREIGN KEY (`pairing_id`) REFERENCES `partner_pairings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `partner_pairings` ADD CONSTRAINT `partner_pairings_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `partner_pairings` ADD CONSTRAINT `partner_pairings_period_id_partner_periods_id_fk` FOREIGN KEY (`period_id`) REFERENCES `partner_periods`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `partner_periods` ADD CONSTRAINT `partner_periods_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `password_resets` ADD CONSTRAINT `password_resets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payment_records` ADD CONSTRAINT `payment_records_membership_id_chapter_memberships_id_fk` FOREIGN KEY (`membership_id`) REFERENCES `chapter_memberships`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_options` ADD CONSTRAINT `poll_options_poll_id_polls_id_fk` FOREIGN KEY (`poll_id`) REFERENCES `polls`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_votes` ADD CONSTRAINT `poll_votes_poll_id_polls_id_fk` FOREIGN KEY (`poll_id`) REFERENCES `polls`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `poll_votes` ADD CONSTRAINT `poll_votes_option_id_poll_options_id_fk` FOREIGN KEY (`option_id`) REFERENCES `poll_options`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `polls` ADD CONSTRAINT `polls_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `polls` ADD CONSTRAINT `polls_announcement_id_announcements_id_fk` FOREIGN KEY (`announcement_id`) REFERENCES `announcements`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_id_users_id_fk` FOREIGN KEY (`id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_industry_id_industries_id_fk` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `referral_notes` ADD CONSTRAINT `referral_notes_referral_id_referrals_id_fk` FOREIGN KEY (`referral_id`) REFERENCES `referrals`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `referrals` ADD CONSTRAINT `referrals_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `resources` ADD CONSTRAINT `resources_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `seat_waitlist` ADD CONSTRAINT `seat_waitlist_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `seat_waitlist` ADD CONSTRAINT `seat_waitlist_industry_id_industries_id_fk` FOREIGN KEY (`industry_id`) REFERENCES `industries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `seat_waitlist` ADD CONSTRAINT `seat_waitlist_application_id_applications_id_fk` FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `standards_acceptances` ADD CONSTRAINT `standards_acceptances_document_id_standards_documents_id_fk` FOREIGN KEY (`document_id`) REFERENCES `standards_documents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `applications_user` ON `applications` (`user_id`);--> statement-breakpoint
CREATE INDEX `audit_log_created` ON `audit_log` (`created_at`);--> statement-breakpoint
CREATE INDEX `auth_attempts_lookup` ON `auth_attempts` (`kind`,`key`,`created_at`);--> statement-breakpoint
CREATE INDEX `memberships_chapter` ON `chapter_memberships` (`chapter_id`);--> statement-breakpoint
CREATE INDEX `messages_conv_created` ON `messages` (`conversation_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `notifications_user` ON `notifications` (`user_id`);--> statement-breakpoint
CREATE INDEX `password_resets_user` ON `password_resets` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);