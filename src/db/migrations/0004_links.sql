CREATE TABLE "capture_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"target_kind" varchar(10) NOT NULL,
	"target_id" uuid NOT NULL,
	"principal_id" text NOT NULL,
	"client_name" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "capture_links_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "capture_links_target_kind_check" CHECK ("capture_links"."target_kind" in ('item', 'place'))
);
--> statement-breakpoint
CREATE TABLE "captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"place_id" uuid NOT NULL,
	"link_id" uuid,
	"storage_key" text NOT NULL,
	"thumbnail_key" text,
	"mime_type" varchar(100) NOT NULL,
	"size" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"filename" varchar(255),
	"processed_at" timestamp,
	"item_id" uuid,
	"deleted_at" timestamp,
	"last_change_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "view_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"view" varchar(20) NOT NULL,
	"target_id" uuid,
	"query" text,
	"principal_id" text NOT NULL,
	"client_name" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "view_links_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "view_links_view_check" CHECK ("view_links"."view" in ('place', 'item', 'search', 'activity'))
);
--> statement-breakpoint
ALTER TABLE "capture_links" ADD CONSTRAINT "capture_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_link_id_capture_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."capture_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "view_links" ADD CONSTRAINT "view_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "capture_links_user_id_idx" ON "capture_links" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "capture_links_expires_at_idx" ON "capture_links" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "captures_user_place_idx" ON "captures" USING btree ("user_id","place_id","created_at","id");--> statement-breakpoint
CREATE INDEX "view_links_user_id_idx" ON "view_links" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "view_links_expires_at_idx" ON "view_links" USING btree ("expires_at");