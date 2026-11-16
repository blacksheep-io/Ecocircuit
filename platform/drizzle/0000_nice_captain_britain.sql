CREATE TABLE `assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`center_id` text NOT NULL,
	`stage` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`center_id`) REFERENCES `centers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "assignments_stage_check" CHECK("assignments"."stage" IN ('collection','recycling')),
	CONSTRAINT "assignments_status_check" CHECK("assignments"."status" IN ('pending','accepted','rejected','completed'))
);
--> statement-breakpoint
CREATE INDEX `assignments_center_status_idx` ON `assignments` (`center_id`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `assignments_active_unique` ON `assignments` (`submission_id`,`stage`) WHERE "assignments"."status" IN ('pending','accepted');--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`detail` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `audit_created_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `centers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`district` text NOT NULL,
	`address` text NOT NULL,
	`phone` text NOT NULL,
	`email` text NOT NULL,
	`hours` text NOT NULL,
	`categories` text NOT NULL,
	`capacity_kg` real NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "centers_kind_check" CHECK("centers"."kind" IN ('collection','recycling')),
	CONSTRAINT "centers_status_check" CHECK("centers"."status" IN ('pending','approved','rejected')),
	CONSTRAINT "centers_capacity_check" CHECK("centers"."capacity_kg" >= 0)
);
--> statement-breakpoint
CREATE INDEX `centers_status_district_idx` ON `centers` (`status`,`district`);--> statement-breakpoint
CREATE INDEX `centers_owner_idx` ON `centers` (`owner_id`);--> statement-breakpoint
CREATE TABLE `submission_images` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`slot` integer NOT NULL,
	`object_key` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "images_slot_check" CHECK("submission_images"."slot" BETWEEN 0 AND 4)
);
--> statement-breakpoint
CREATE INDEX `images_submission_idx` ON `submission_images` (`submission_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `images_key_unique` ON `submission_images` (`object_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `images_submission_slot_unique` ON `submission_images` (`submission_id`,`slot`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`message` text NOT NULL,
	`submission_id` text,
	`read_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `notifications_user_read_idx` ON `notifications` (`user_id`,`read_at`);--> statement-breakpoint
CREATE TABLE `processing_records` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`assignment_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`measured_weight_kg` real NOT NULL,
	`reused_units` integer NOT NULL,
	`refurbished_units` integer NOT NULL,
	`reused_kg` real NOT NULL,
	`refurbished_kg` real NOT NULL,
	`recycled_kg` real NOT NULL,
	`disposed_kg` real NOT NULL,
	`note` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "processing_mass_check" CHECK("processing_records"."measured_weight_kg" > 0 AND "processing_records"."reused_kg" >= 0 AND "processing_records"."refurbished_kg" >= 0 AND "processing_records"."recycled_kg" >= 0 AND "processing_records"."disposed_kg" >= 0 AND abs("processing_records"."measured_weight_kg" - "processing_records"."reused_kg" - "processing_records"."refurbished_kg" - "processing_records"."recycled_kg" - "processing_records"."disposed_kg") < 0.011),
	CONSTRAINT "processing_units_check" CHECK("processing_records"."reused_units" >= 0 AND "processing_records"."refurbished_units" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `processing_submission_unique` ON `processing_records` (`submission_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `processing_assignment_unique` ON `processing_records` (`assignment_id`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`window` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`condition` text NOT NULL,
	`quantity` integer NOT NULL,
	`estimated_weight_kg` real NOT NULL,
	`description` text NOT NULL,
	`method` text NOT NULL,
	`district` text NOT NULL,
	`address` text NOT NULL,
	`center_id` text,
	`status` text DEFAULT 'submitted' NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`mutation_token` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`center_id`) REFERENCES `centers`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "submissions_status_check" CHECK("submissions"."status" IN ('submitted','assigned','collected','processing','completed','cancelled')),
	CONSTRAINT "submissions_quantity_check" CHECK("submissions"."quantity" BETWEEN 1 AND 1000),
	CONSTRAINT "submissions_weight_check" CHECK("submissions"."estimated_weight_kg" > 0),
	CONSTRAINT "submissions_method_check" CHECK("submissions"."method" IN ('pickup','dropoff'))
);
--> statement-breakpoint
CREATE INDEX `submissions_user_status_idx` ON `submissions` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `submissions_status_created_idx` ON `submissions` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`district` text DEFAULT '' NOT NULL,
	`role` text DEFAULT 'consumer' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "users_role_check" CHECK("users"."role" IN ('consumer','collector','recycler','admin'))
);
--> statement-breakpoint
CREATE INDEX `users_email_idx` ON `users` (`email`);