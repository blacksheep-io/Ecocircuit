import { sqliteTable, text, integer, real, index, uniqueIndex, check, primaryKey } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const hostedFileChunks = sqliteTable("hosted_file_chunks", {
  objectKey: text("object_key").notNull(),
  part: integer("part").notNull(),
  encoded: text("encoded").notNull(),
}, table => [
  primaryKey({columns:[table.objectKey, table.part]}),
  check("hosted_file_part_bounds", sql`typeof(${table.part})='integer' AND ${table.part} BETWEEN 0 AND 13`),
  check("hosted_file_chunk_size", sql`typeof(${table.encoded})='text' AND length(${table.encoded}) BETWEEN 4 AND 524288`),
]);

export const hostedAccounts = sqliteTable("hosted_accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull(),
}, table => [uniqueIndex("hosted_accounts_email_unique").on(table.email)]);

export const hostedSessions = sqliteTable("hosted_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: text("member_id").references(() => hostedAccounts.id, {onDelete: "cascade"}),
  ownerMarker: text("owner_marker"),
  expiresAt: integer("expires_at").notNull(),
}, table => [
  index("hosted_sessions_expiry_idx").on(table.expiresAt),
  check("hosted_sessions_single_identity", sql`(${table.memberId} IS NULL) != (${table.ownerMarker} IS NULL)`),
]);

export const users = sqliteTable("users", {
  id:text("id").primaryKey(), email:text("email").notNull(), name:text("name").notNull(),
  phone:text("phone").notNull().default(""), district:text("district").notNull().default(""),
  role:text("role").notNull().default("consumer"), createdAt:text("created_at").notNull(), updatedAt:text("updated_at").notNull(),
}, t => [index("users_email_idx").on(t.email), check("users_role_check",sql`${t.role} IN ('consumer','collector','recycler','admin')`)]);
export const categories = sqliteTable("categories", { id:text("id").primaryKey(), name:text("name").notNull(), active:integer("active").notNull().default(1) });
export const educationalArticles = sqliteTable("educational_articles", {
  id:text("id").primaryKey(),slug:text("slug").notNull(),title:text("title").notNull(),category:text("category").notNull(),excerpt:text("excerpt").notNull(),
  readMinutes:integer("read_minutes").notNull(),body:text("body").notNull(),sources:text("sources").notNull(),published:integer("published").notNull().default(0),
  createdBy:text("created_by").notNull().references(()=>users.id,{onDelete:"restrict"}),updatedBy:text("updated_by").notNull().references(()=>users.id,{onDelete:"restrict"}),
  createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[uniqueIndex("articles_slug_unique").on(t.slug),index("articles_published_updated_idx").on(t.published,t.updatedAt),check("articles_published_check",sql`${t.published} IN (0,1)`),check("articles_read_minutes_check",sql`${t.readMinutes} BETWEEN 1 AND 60`),check("articles_body_check",sql`json_valid(${t.body}) AND json_type(${t.body})='array' AND json_array_length(${t.body}) BETWEEN 1 AND 50`),check("articles_sources_check",sql`json_valid(${t.sources}) AND json_type(${t.sources})='array' AND json_array_length(${t.sources}) BETWEEN 1 AND 8`)]);
export const centers = sqliteTable("centers", {
  id:text("id").primaryKey(), ownerId:text("owner_id").notNull().references(()=>users.id,{onDelete:"restrict"}),
  name:text("name").notNull(), kind:text("kind").notNull(), district:text("district").notNull(), address:text("address").notNull(),
  phone:text("phone").notNull(), email:text("email").notNull(), hours:text("hours").notNull(), categories:text("categories").notNull(),
  capacityKg:real("capacity_kg").notNull(), status:text("status").notNull().default("pending"), createdAt:text("created_at").notNull(), updatedAt:text("updated_at").notNull(),
},t=>[index("centers_status_district_idx").on(t.status,t.district),index("centers_owner_idx").on(t.ownerId),check("centers_kind_check",sql`${t.kind} IN ('collection','recycling')`),check("centers_status_check",sql`${t.status} IN ('pending','approved','rejected')`),check("centers_capacity_check",sql`${t.capacityKg} >= 0`)]);
export const submissions = sqliteTable("submissions", {
  id:text("id").primaryKey(), userId:text("user_id").notNull().references(()=>users.id,{onDelete:"restrict"}), title:text("title").notNull(), category:text("category").notNull(),
  condition:text("condition").notNull(),quantity:integer("quantity").notNull(),estimatedWeightKg:real("estimated_weight_kg").notNull(),description:text("description").notNull(),method:text("method").notNull(),
  district:text("district").notNull(),address:text("address").notNull(),centerId:text("center_id").references(()=>centers.id,{onDelete:"restrict"}),status:text("status").notNull().default("submitted"),
  version:integer("version").notNull().default(0),mutationToken:text("mutation_token").notNull().default(""),createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("submissions_user_status_idx").on(t.userId,t.status),index("submissions_status_created_idx").on(t.status,t.createdAt),check("submissions_status_check",sql`${t.status} IN ('submitted','assigned','collected','processing','completed','cancelled')`),check("submissions_quantity_check",sql`${t.quantity} BETWEEN 1 AND 1000`),check("submissions_weight_check",sql`${t.estimatedWeightKg} > 0`),check("submissions_method_check",sql`${t.method} IN ('pickup','dropoff')`)]);
export const assignments = sqliteTable("assignments", {
  id:text("id").primaryKey(),submissionId:text("submission_id").notNull().references(()=>submissions.id,{onDelete:"restrict"}),centerId:text("center_id").notNull().references(()=>centers.id,{onDelete:"restrict"}),
  stage:text("stage").notNull(),status:text("status").notNull().default("pending"),note:text("note").notNull().default(""),createdBy:text("created_by").notNull().references(()=>users.id,{onDelete:"restrict"}),createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("assignments_center_status_idx").on(t.centerId,t.status),uniqueIndex("assignments_active_unique").on(t.submissionId,t.stage).where(sql`${t.status} IN ('pending','accepted')`),check("assignments_stage_check",sql`${t.stage} IN ('collection','recycling')`),check("assignments_status_check",sql`${t.status} IN ('pending','accepted','rejected','completed')`)]);
export const images = sqliteTable("submission_images", {id:text("id").primaryKey(),submissionId:text("submission_id").notNull().references(()=>submissions.id,{onDelete:"restrict"}),slot:integer("slot").notNull(),objectKey:text("object_key").notNull(),mime:text("mime").notNull(),size:integer("size").notNull(),createdAt:text("created_at").notNull()},t=>[index("images_submission_idx").on(t.submissionId),uniqueIndex("images_key_unique").on(t.objectKey),uniqueIndex("images_submission_slot_unique").on(t.submissionId,t.slot),check("images_slot_check",sql`${t.slot} BETWEEN 0 AND 4`)]);
export const processingRecords = sqliteTable("processing_records", {
  id:text("id").primaryKey(),submissionId:text("submission_id").notNull().references(()=>submissions.id,{onDelete:"restrict"}),assignmentId:text("assignment_id").notNull().references(()=>assignments.id,{onDelete:"restrict"}),actorId:text("actor_id").notNull().references(()=>users.id,{onDelete:"restrict"}),
  measuredWeightKg:real("measured_weight_kg").notNull(),reusedUnits:integer("reused_units").notNull(),refurbishedUnits:integer("refurbished_units").notNull(),reusedKg:real("reused_kg").notNull(),refurbishedKg:real("refurbished_kg").notNull(),recycledKg:real("recycled_kg").notNull(),disposedKg:real("disposed_kg").notNull(),note:text("note").notNull(),createdAt:text("created_at").notNull(),
},t=>[uniqueIndex("processing_submission_unique").on(t.submissionId),uniqueIndex("processing_assignment_unique").on(t.assignmentId),check("processing_mass_check",sql`${t.measuredWeightKg} > 0 AND ${t.reusedKg} >= 0 AND ${t.refurbishedKg} >= 0 AND ${t.recycledKg} >= 0 AND ${t.disposedKg} >= 0 AND abs(${t.measuredWeightKg} - ${t.reusedKg} - ${t.refurbishedKg} - ${t.recycledKg} - ${t.disposedKg}) < 0.011`),check("processing_units_check",sql`${t.reusedUnits} >= 0 AND ${t.refurbishedUnits} >= 0`)]);
export const notifications = sqliteTable("notifications", {id:text("id").primaryKey(),userId:text("user_id").notNull().references(()=>users.id,{onDelete:"restrict"}),title:text("title").notNull(),message:text("message").notNull(),submissionId:text("submission_id").references(()=>submissions.id,{onDelete:"restrict"}),readAt:text("read_at"),createdAt:text("created_at").notNull()},t=>[index("notifications_user_read_idx").on(t.userId,t.readAt)]);
export const auditLogs = sqliteTable("audit_logs", {id:text("id").primaryKey(),actorId:text("actor_id").notNull().references(()=>users.id,{onDelete:"restrict"}),action:text("action").notNull(),entityType:text("entity_type").notNull(),entityId:text("entity_id").notNull(),detail:text("detail").notNull(),createdAt:text("created_at").notNull()},t=>[index("audit_created_idx").on(t.createdAt)]);
export const rateLimits = sqliteTable("rate_limits", {key:text("key").primaryKey(),window:integer("window").notNull(),count:integer("count").notNull()});

// A submission is the tracked batch. Individual device identities are optional;
// adding traceability never splits or rewrites an existing submission.
// 0002_traceability.sql also installs cross-row/count/integer integrity triggers
// and automatic batch identities, which Drizzle's table snapshot cannot model.
export const traceBatches = sqliteTable("trace_batches", {
  submissionId:text("submission_id").primaryKey().references(()=>submissions.id,{onDelete:"restrict"}),
  batchCode:text("batch_code").notNull(), publicToken:text("public_token").notNull(),
  publicEnabled:integer("public_enabled").notNull().default(0), createdAt:text("created_at").notNull(),
},t=>[
  uniqueIndex("trace_batches_code_unique").on(t.batchCode), uniqueIndex("trace_batches_token_unique").on(t.publicToken),
  check("trace_batches_public_check",sql`${t.publicEnabled} IN (0,1)`),
  check("trace_batches_token_check",sql`length(${t.publicToken}) = 64 AND ${t.publicToken} NOT GLOB '*[^0-9a-f]*'`),
]);
export const trackedDevices = sqliteTable("tracked_devices", {
  id:text("id").primaryKey(), submissionId:text("submission_id").notNull().references(()=>traceBatches.submissionId,{onDelete:"restrict"}),
  publicToken:text("public_token").notNull(), label:text("label").notNull(), serialNumber:text("serial_number").notNull().default(""),
  createdBy:text("created_by").notNull().references(()=>users.id,{onDelete:"restrict"}), createdAt:text("created_at").notNull(),
},t=>[
  uniqueIndex("tracked_devices_token_unique").on(t.publicToken), index("tracked_devices_submission_idx").on(t.submissionId),
  check("tracked_devices_token_check",sql`length(${t.publicToken}) = 64 AND ${t.publicToken} NOT GLOB '*[^0-9a-f]*'`),
  check("tracked_devices_label_check",sql`length(trim(${t.label})) BETWEEN 1 AND 120`),
  check("tracked_devices_serial_check",sql`length(${t.serialNumber}) <= 120`),
]);
export const lifecycleEvents = sqliteTable("lifecycle_events", {
  id:text("id").primaryKey(), submissionId:text("submission_id").notNull().references(()=>traceBatches.submissionId,{onDelete:"restrict"}),
  deviceId:text("device_id").references(()=>trackedDevices.id,{onDelete:"restrict"}), kind:text("kind").notNull(), statusSnapshot:text("status_snapshot").notNull(),
  actorId:text("actor_id").notNull().references(()=>users.id,{onDelete:"restrict"}), facilityId:text("facility_id").references(()=>centers.id,{onDelete:"restrict"}),
  note:text("note").notNull().default(""), occurredAt:text("occurred_at").notNull(), recordedAt:text("recorded_at").notNull(),
},t=>[
  index("lifecycle_events_submission_time_idx").on(t.submissionId,t.occurredAt,t.id), index("lifecycle_events_device_idx").on(t.deviceId),
  check("lifecycle_events_kind_check",sql`${t.kind} IN ('transport','received','inspection','decision','destination')`),
  check("lifecycle_events_status_check",sql`${t.statusSnapshot} IN ('submitted','assigned','collected','processing','completed','cancelled')`),
  check("lifecycle_events_note_check",sql`length(${t.note}) <= 4000`),
]);
export const traceEvidence = sqliteTable("trace_evidence", {
  id:text("id").primaryKey(), eventId:text("event_id").notNull().references(()=>lifecycleEvents.id,{onDelete:"restrict"}),
  slot:integer("slot").notNull(), objectKey:text("object_key").notNull(), mime:text("mime").notNull(), size:integer("size").notNull(),
  uploadedBy:text("uploaded_by").notNull().references(()=>users.id,{onDelete:"restrict"}), createdAt:text("created_at").notNull(),
},t=>[
  uniqueIndex("trace_evidence_object_unique").on(t.objectKey), uniqueIndex("trace_evidence_event_slot_unique").on(t.eventId,t.slot),
  check("trace_evidence_slot_check",sql`typeof(${t.slot}) = 'integer' AND ${t.slot} BETWEEN 0 AND 4`),
  check("trace_evidence_mime_check",sql`${t.mime} IN ('image/jpeg','image/png','image/webp')`),
  check("trace_evidence_size_check",sql`typeof(${t.size}) = 'integer' AND ${t.size} BETWEEN 1 AND 5242880`),
]);
