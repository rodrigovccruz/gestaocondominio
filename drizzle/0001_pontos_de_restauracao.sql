CREATE TABLE "condo_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"ownerId" integer NOT NULL,
	"tag" varchar(80) NOT NULL,
	"revision" integer NOT NULL,
	"state" jsonb NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "condo_snapshots" ADD CONSTRAINT "condo_snapshots_ownerId_users_id_fk" FOREIGN KEY ("ownerId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "condo_snapshots_ownerId_tag_unique" ON "condo_snapshots" USING btree ("ownerId","tag");