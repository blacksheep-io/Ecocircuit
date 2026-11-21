CREATE TABLE `hosted_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hosted_accounts_email_unique` ON `hosted_accounts` (`email`);--> statement-breakpoint
CREATE TABLE `hosted_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`member_id` text,
	`owner_marker` text,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`member_id`) REFERENCES `hosted_accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "hosted_sessions_single_identity" CHECK(("hosted_sessions"."member_id" IS NULL) != ("hosted_sessions"."owner_marker" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `hosted_sessions_expiry_idx` ON `hosted_sessions` (`expires_at`);