-- Starting data carried over from the original Lovable app.
INSERT INTO `industries` (`id`, `name`) VALUES
 (UUID(),'Accounting & Tax'),(UUID(),'Architecture'),(UUID(),'Auto Repair'),(UUID(),'Banking'),(UUID(),'Chiropractic'),(UUID(),'Cleaning & Janitorial'),
 (UUID(),'Commercial Real Estate'),(UUID(),'Construction & Contracting'),(UUID(),'Dental'),(UUID(),'Digital Marketing'),(UUID(),'Electrical'),
 (UUID(),'Financial Planning'),(UUID(),'Fitness & Wellness'),(UUID(),'Graphic Design & Printing'),(UUID(),'Health Insurance'),(UUID(),'HVAC'),
 (UUID(),'Information Technology'),(UUID(),'Landscaping'),(UUID(),'Law - Business'),(UUID(),'Law - Family & Estate'),(UUID(),'Mortgage Lending'),
 (UUID(),'Photography & Video'),(UUID(),'Plumbing'),(UUID(),'Property & Casualty Insurance'),(UUID(),'Property Management'),
 (UUID(),'Residential Real Estate'),(UUID(),'Restaurant & Catering'),(UUID(),'Roofing'),(UUID(),'Staffing & Recruiting'),(UUID(),'Title & Escrow');
--> statement-breakpoint
SET @harlingen = UUID();
--> statement-breakpoint
INSERT INTO `chapters` (`id`, `name`, `area_served`, `status`, `meeting_schedule`, `default_location`, `timezone`, `seat_capacity`)
VALUES (@harlingen, 'Harlingen', 'Harlingen and the Rio Grande Valley', 'forming', 'Second Tuesday of each month, 7:30 AM', 'To be announced', 'America/Chicago', 30);
--> statement-breakpoint
INSERT INTO `conversations` (`id`, `kind`, `chapter_id`, `name`) VALUES (UUID(), 'chapter', @harlingen, 'Harlingen Chapter Chat');
--> statement-breakpoint
INSERT INTO `industry_seats` (`id`, `chapter_id`, `industry_id`) SELECT UUID(), @harlingen, `id` FROM `industries` WHERE `is_active` = true;
--> statement-breakpoint
INSERT INTO `standards_documents` (`id`, `kind`, `version`, `body`) VALUES
 (UUID(), 'confidentiality', 1, 'What is shared in the Inner Circle stays in the Inner Circle. Do not share another member''s business information, challenges, or numbers outside your chapter without their permission.'),
 (UUID(), 'community', 1, 'Show up prepared. Bring real challenges, not polished updates. Give direct, respectful advice. Follow through on what you commit to, and report back. No selling to members inside chapter discussions. Treat every member''s time and trust as valuable.');
--> statement-breakpoint
INSERT INTO `email_templates` (`key`, `subject`, `body`) VALUES
 ('application_approved','Welcome to the EPN Inner Circle','Your application has been approved. Sign in to accept the confidentiality agreement and complete your profile.'),
 ('application_waitlisted','Your EPN Inner Circle application','The industry seat you applied for in this chapter is currently held. You are on the waiting list and we will contact you when it opens.'),
 ('application_declined','Your EPN Inner Circle application','Thank you for applying. We are not able to offer membership at this time.'),
 ('application_more_info','More information needed for your application','We need a little more information to review your application. Sign in to see the request.');
--> statement-breakpoint
INSERT INTO `app_settings` (`key`, `value`) VALUES
 ('follow_up_thresholds', '{"missed_checkins":2,"missed_meetings":2,"days_without_signin":14}'),
 ('grace_period_days', '7');
