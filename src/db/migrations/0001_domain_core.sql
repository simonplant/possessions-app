DROP TABLE "item_history" CASCADE;--> statement-breakpoint
DROP TABLE "undo_operations" CASCADE;--> statement-breakpoint
DROP TABLE "search_index" CASCADE;--> statement-breakpoint
DROP TABLE "documents" CASCADE;--> statement-breakpoint
ALTER TABLE "containers" DROP CONSTRAINT "containers_current_location_id_locations_id_fk";
--> statement-breakpoint
ALTER TABLE "containers" DROP CONSTRAINT "containers_current_area_id_areas_id_fk";
--> statement-breakpoint
DROP INDEX "items_state_idx";--> statement-breakpoint
DROP INDEX "items_created_at_idx";--> statement-breakpoint
DROP INDEX "items_verified_at_idx";--> statement-breakpoint
DROP INDEX "items_last_accessed_at_idx";--> statement-breakpoint
DROP INDEX "containers_location_id_idx";--> statement-breakpoint
DROP INDEX "containers_area_id_idx";--> statement-breakpoint
DROP INDEX "containers_nfc_tag_id_idx";--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "state" SET DATA TYPE varchar(20);--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "state" SET DEFAULT 'ACTIVE';--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "quantity" SET DATA TYPE integer;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "quantity" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "quantity" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "value" SET DATA TYPE numeric(12, 2);--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "containers" ADD CONSTRAINT "containers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "locations_user_id_idx" ON "locations" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "areas_location_id_idx" ON "areas" USING btree ("location_id");--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "sub_category";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "condition";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "condition_photos";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "dimensions";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "weight";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "images";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "ai_extracted_data";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "purchase_price";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "current_value";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "loaned_to";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "loaned_date";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "expected_return_date";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "listing_platform";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "listing_price";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "listing_url";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "listed_at";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "sold_price";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "sold_at";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "disposed_at";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "disposal_method";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "disposal_notes";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "destination";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "last_verified_at";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "verification_due_at";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "staleness_score";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "needs_review";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "last_accessed_at";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "type";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "facility_name";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "unit_number";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "access_code";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "monthly_cost";--> statement-breakpoint
ALTER TABLE "locations" DROP COLUMN "cost_start_date";--> statement-breakpoint
ALTER TABLE "areas" DROP COLUMN "type";--> statement-breakpoint
ALTER TABLE "areas" DROP COLUMN "floor";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "type";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "current_location_id";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "current_area_id";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "external_id";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "nfc_tag_id";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "is_sealed";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "is_packed";--> statement-breakpoint
ALTER TABLE "containers" DROP COLUMN "external_photo_url";--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_state_check" CHECK ("items"."state" in ('ACTIVE', 'LOANED', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN'));--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_quantity_check" CHECK ("items"."quantity" >= 1);--> statement-breakpoint
CREATE TABLE "item_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"item_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"storage_key" text NOT NULL,
	"thumbnail_key" text,
	"mime_type" varchar(100) NOT NULL,
	"size" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"filename" varchar(255),
	"deleted_at" timestamp,
	"last_change_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "item_files_kind_check" CHECK ("item_files"."kind" in ('photo', 'receipt', 'warranty', 'manual', 'other'))
);
--> statement-breakpoint
CREATE TABLE "change_rows" (
	"change_id" uuid NOT NULL,
	"entity" varchar(20) NOT NULL,
	"entity_id" uuid NOT NULL,
	"before" jsonb,
	"after" jsonb NOT NULL,
	CONSTRAINT "change_rows_change_id_entity_entity_id_pk" PRIMARY KEY("change_id","entity","entity_id")
);
--> statement-breakpoint
CREATE TABLE "changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "changes_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"kind" varchar(50) NOT NULL,
	"summary" text NOT NULL,
	"actor_type" varchar(10) NOT NULL,
	"principal_id" text NOT NULL,
	"client_name" text NOT NULL,
	"undoes_change_id" uuid,
	"undone_by_change_id" uuid,
	"created_at" timestamp NOT NULL,
	CONSTRAINT "changes_seq_unique" UNIQUE("seq")
);
--> statement-breakpoint
ALTER TABLE "areas" ADD COLUMN "user_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "areas" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "areas" ADD COLUMN "last_change_id" uuid;--> statement-breakpoint
ALTER TABLE "containers" ADD COLUMN "area_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "containers" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "containers" ADD COLUMN "last_change_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "state_note" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "counterparty" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "last_change_id" uuid;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "last_change_id" uuid;--> statement-breakpoint
ALTER TABLE "item_files" ADD CONSTRAINT "item_files_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_files" ADD CONSTRAINT "item_files_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_rows" ADD CONSTRAINT "change_rows_change_id_changes_id_fk" FOREIGN KEY ("change_id") REFERENCES "public"."changes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "changes" ADD CONSTRAINT "changes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_files_item_id_idx" ON "item_files" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "item_files_user_id_idx" ON "item_files" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "change_rows_entity_idx" ON "change_rows" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "changes_user_seq_idx" ON "changes" USING btree ("user_id","seq" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "containers" ADD CONSTRAINT "containers_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "areas_user_id_idx" ON "areas" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "containers_area_id_idx" ON "containers" USING btree ("area_id");