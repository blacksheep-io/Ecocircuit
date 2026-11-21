CREATE TABLE `lifecycle_events` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`device_id` text,
	`kind` text NOT NULL,
	`status_snapshot` text NOT NULL,
	`actor_id` text NOT NULL,
	`facility_id` text,
	`note` text DEFAULT '' NOT NULL,
	`occurred_at` text NOT NULL,
	`recorded_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `trace_batches`(`submission_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`device_id`) REFERENCES `tracked_devices`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`facility_id`) REFERENCES `centers`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "lifecycle_events_kind_check" CHECK("lifecycle_events"."kind" IN ('transport','received','inspection','decision','destination')),
	CONSTRAINT "lifecycle_events_status_check" CHECK("lifecycle_events"."status_snapshot" IN ('submitted','assigned','collected','processing','completed','cancelled')),
	CONSTRAINT "lifecycle_events_note_check" CHECK(length("lifecycle_events"."note") <= 4000)
);

--> statement-breakpoint
CREATE INDEX `lifecycle_events_submission_time_idx` ON `lifecycle_events` (`submission_id`,`occurred_at`,`id`);
--> statement-breakpoint
CREATE INDEX `lifecycle_events_device_idx` ON `lifecycle_events` (`device_id`);
--> statement-breakpoint
CREATE TABLE `trace_batches` (
	`submission_id` text PRIMARY KEY NOT NULL,
	`batch_code` text NOT NULL,
	`public_token` text NOT NULL,
	`public_enabled` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "trace_batches_public_check" CHECK("trace_batches"."public_enabled" IN (0,1)),
	CONSTRAINT "trace_batches_token_check" CHECK(length("trace_batches"."public_token") = 64 AND "trace_batches"."public_token" NOT GLOB '*[^0-9a-f]*')
);

--> statement-breakpoint
CREATE UNIQUE INDEX `trace_batches_code_unique` ON `trace_batches` (`batch_code`);
--> statement-breakpoint
CREATE UNIQUE INDEX `trace_batches_token_unique` ON `trace_batches` (`public_token`);
--> statement-breakpoint
CREATE TABLE `trace_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`slot` integer NOT NULL,
	`object_key` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`uploaded_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `lifecycle_events`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "trace_evidence_slot_check" CHECK(typeof("trace_evidence"."slot") = 'integer' AND "trace_evidence"."slot" BETWEEN 0 AND 4),
	CONSTRAINT "trace_evidence_mime_check" CHECK("trace_evidence"."mime" IN ('image/jpeg','image/png','image/webp')),
	CONSTRAINT "trace_evidence_size_check" CHECK(typeof("trace_evidence"."size") = 'integer' AND "trace_evidence"."size" BETWEEN 1 AND 5242880)
);

--> statement-breakpoint
CREATE UNIQUE INDEX `trace_evidence_object_unique` ON `trace_evidence` (`object_key`);
--> statement-breakpoint
CREATE UNIQUE INDEX `trace_evidence_event_slot_unique` ON `trace_evidence` (`event_id`,`slot`);
--> statement-breakpoint
CREATE TABLE `tracked_devices` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`public_token` text NOT NULL,
	`label` text NOT NULL,
	`serial_number` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `trace_batches`(`submission_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "tracked_devices_token_check" CHECK(length("tracked_devices"."public_token") = 64 AND "tracked_devices"."public_token" NOT GLOB '*[^0-9a-f]*'),
	CONSTRAINT "tracked_devices_label_check" CHECK(length(trim("tracked_devices"."label")) BETWEEN 1 AND 120),
	CONSTRAINT "tracked_devices_serial_check" CHECK(length("tracked_devices"."serial_number") <= 120)
);

--> statement-breakpoint
CREATE UNIQUE INDEX `tracked_devices_token_unique` ON `tracked_devices` (`public_token`);
--> statement-breakpoint
CREATE INDEX `tracked_devices_submission_idx` ON `tracked_devices` (`submission_id`);

--> statement-breakpoint
-- Identity metadata is additive. No existing lifecycle fact, actor, or date is inferred.
INSERT INTO trace_batches (submission_id,batch_code,public_token,public_enabled,created_at)
SELECT id,'ECB-' || lower(hex(randomblob(10))),lower(hex(randomblob(32))),0,created_at FROM submissions;

--> statement-breakpoint
CREATE TRIGGER trace_batch_after_submission
AFTER INSERT ON submissions
BEGIN
  INSERT INTO trace_batches (submission_id,batch_code,public_token,public_enabled,created_at)
  VALUES (NEW.id,'ECB-' || lower(hex(randomblob(10))),lower(hex(randomblob(32))),0,NEW.created_at);
END;

--> statement-breakpoint
CREATE TRIGGER tracked_device_count_insert
BEFORE INSERT ON tracked_devices
WHEN (SELECT count(*) FROM tracked_devices WHERE submission_id=NEW.submission_id) + 1 > (SELECT quantity FROM submissions WHERE id=NEW.submission_id)
BEGIN
  SELECT RAISE(ABORT,'Tracked device count exceeds submitted quantity');
END;

--> statement-breakpoint
CREATE TRIGGER tracked_device_count_update
BEFORE UPDATE OF submission_id ON tracked_devices
WHEN (SELECT count(*) FROM tracked_devices WHERE submission_id=NEW.submission_id AND id<>OLD.id) + 1 > (SELECT quantity FROM submissions WHERE id=NEW.submission_id)
BEGIN
  SELECT RAISE(ABORT,'Tracked device count exceeds submitted quantity');
END;

--> statement-breakpoint
CREATE TRIGGER tracked_device_batch_immutable
BEFORE UPDATE OF submission_id ON tracked_devices
WHEN NEW.submission_id<>OLD.submission_id
BEGIN
  SELECT RAISE(ABORT,'Tracked device batch identity cannot be reassigned');
END;

--> statement-breakpoint
CREATE TRIGGER trace_batch_token_namespace_insert
BEFORE INSERT ON trace_batches
WHEN EXISTS (SELECT 1 FROM tracked_devices WHERE public_token=NEW.public_token)
BEGIN
  SELECT RAISE(ABORT,'Tracking token already exists');
END;

--> statement-breakpoint
CREATE TRIGGER trace_batch_token_namespace_update
BEFORE UPDATE OF public_token ON trace_batches
WHEN EXISTS (SELECT 1 FROM tracked_devices WHERE public_token=NEW.public_token)
BEGIN
  SELECT RAISE(ABORT,'Tracking token already exists');
END;

--> statement-breakpoint
CREATE TRIGGER tracked_device_token_namespace_insert
BEFORE INSERT ON tracked_devices
WHEN EXISTS (SELECT 1 FROM trace_batches WHERE public_token=NEW.public_token)
BEGIN
  SELECT RAISE(ABORT,'Tracking token already exists');
END;

--> statement-breakpoint
CREATE TRIGGER tracked_device_token_namespace_update
BEFORE UPDATE OF public_token ON tracked_devices
WHEN EXISTS (SELECT 1 FROM trace_batches WHERE public_token=NEW.public_token)
BEGIN
  SELECT RAISE(ABORT,'Tracking token already exists');
END;

--> statement-breakpoint
CREATE TRIGGER lifecycle_device_parent_insert
BEFORE INSERT ON lifecycle_events
WHEN NEW.device_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tracked_devices WHERE id=NEW.device_id AND submission_id=NEW.submission_id)
BEGIN
  SELECT RAISE(ABORT,'Lifecycle device does not belong to this batch');
END;

--> statement-breakpoint
CREATE TRIGGER lifecycle_device_parent_update
BEFORE UPDATE OF device_id,submission_id ON lifecycle_events
WHEN NEW.device_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tracked_devices WHERE id=NEW.device_id AND submission_id=NEW.submission_id)
BEGIN
  SELECT RAISE(ABORT,'Lifecycle device does not belong to this batch');
END;

--> statement-breakpoint
-- Future-write integrity guards preserve historical records in place.
CREATE TRIGGER submission_quantity_integrity_insert
BEFORE INSERT ON submissions
WHEN typeof(NEW.quantity)<>'integer'
BEGIN
  SELECT RAISE(ABORT,'Submission quantity must be an integer');
END;

--> statement-breakpoint
CREATE TRIGGER submission_quantity_integrity_update
BEFORE UPDATE OF quantity ON submissions
WHEN typeof(NEW.quantity)<>'integer' OR NEW.quantity < (SELECT count(*) FROM tracked_devices WHERE submission_id=NEW.id)
BEGIN
  SELECT RAISE(ABORT,'Submission quantity must be an integer and retain tracked devices');
END;

--> statement-breakpoint
CREATE TRIGGER processing_integrity_insert
BEFORE INSERT ON processing_records
WHEN NOT EXISTS (SELECT 1 FROM assignments WHERE id=NEW.assignment_id AND submission_id=NEW.submission_id AND stage='recycling')
  OR typeof(NEW.reused_units)<>'integer' OR typeof(NEW.refurbished_units)<>'integer'
  OR NEW.reused_units + NEW.refurbished_units > (SELECT quantity FROM submissions WHERE id=NEW.submission_id)
  OR (NEW.reused_units=0)<>(NEW.reused_kg=0) OR (NEW.refurbished_units=0)<>(NEW.refurbished_kg=0)
BEGIN
  SELECT RAISE(ABORT,'Processing record must match its recycling assignment and device counts');
END;

--> statement-breakpoint
CREATE TRIGGER processing_integrity_update
BEFORE UPDATE ON processing_records
WHEN NOT EXISTS (SELECT 1 FROM assignments WHERE id=NEW.assignment_id AND submission_id=NEW.submission_id AND stage='recycling')
  OR typeof(NEW.reused_units)<>'integer' OR typeof(NEW.refurbished_units)<>'integer'
  OR NEW.reused_units + NEW.refurbished_units > (SELECT quantity FROM submissions WHERE id=NEW.submission_id)
  OR (NEW.reused_units=0)<>(NEW.reused_kg=0) OR (NEW.refurbished_units=0)<>(NEW.refurbished_kg=0)
BEGIN
  SELECT RAISE(ABORT,'Processing record must match its recycling assignment and device counts');
END;
