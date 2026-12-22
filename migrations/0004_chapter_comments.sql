CREATE TABLE `chapter_comments` (
	`id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`body` text NOT NULL,
	`edited_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `chapter_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `chapter_comments` ADD CONSTRAINT `chapter_comments_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapter_comments` ADD CONSTRAINT `chapter_comments_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `chapter_comments_chapter_created` ON `chapter_comments` (`chapter_id`,`created_at`);