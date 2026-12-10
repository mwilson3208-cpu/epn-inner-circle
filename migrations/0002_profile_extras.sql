CREATE TABLE `profile_photos` (
	`user_id` varchar(36) NOT NULL,
	`mime` varchar(32) NOT NULL,
	`data` mediumblob NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `profile_photos_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `profiles` ADD `ideal_referral` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `referral_partners` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `service_area` varchar(255);--> statement-breakpoint
ALTER TABLE `profiles` ADD `about_me` text;--> statement-breakpoint
ALTER TABLE `profile_photos` ADD CONSTRAINT `profile_photos_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;