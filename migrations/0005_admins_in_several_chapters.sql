ALTER TABLE `chapter_memberships` DROP INDEX `one_active_membership`;--> statement-breakpoint
ALTER TABLE `industry_seats` DROP INDEX `one_occupied_seat_per_member`;--> statement-breakpoint
ALTER TABLE `chapter_memberships` ADD CONSTRAINT `one_active_membership_per_chapter` UNIQUE(`open_user_key`,`chapter_id`);--> statement-breakpoint
ALTER TABLE `industry_seats` ADD CONSTRAINT `one_occupied_seat_per_member_chapter` UNIQUE(`member_id`,`chapter_id`);