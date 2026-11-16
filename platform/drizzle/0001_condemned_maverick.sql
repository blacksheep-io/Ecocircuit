CREATE TABLE `educational_articles` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`excerpt` text NOT NULL,
	`read_minutes` integer NOT NULL,
	`body` text NOT NULL,
	`sources` text NOT NULL,
	`published` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`updated_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "articles_published_check" CHECK("educational_articles"."published" IN (0,1)),
	CONSTRAINT "articles_read_minutes_check" CHECK("educational_articles"."read_minutes" BETWEEN 1 AND 60),
	CONSTRAINT "articles_body_check" CHECK(json_valid("educational_articles"."body") AND json_type("educational_articles"."body")='array' AND json_array_length("educational_articles"."body") BETWEEN 1 AND 50),
	CONSTRAINT "articles_sources_check" CHECK(json_valid("educational_articles"."sources") AND json_type("educational_articles"."sources")='array' AND json_array_length("educational_articles"."sources") BETWEEN 1 AND 8)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `articles_slug_unique` ON `educational_articles` (`slug`);--> statement-breakpoint
CREATE INDEX `articles_published_updated_idx` ON `educational_articles` (`published`,`updated_at`);