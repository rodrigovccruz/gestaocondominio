CREATE TABLE "condo_receipts" (
	"id" serial PRIMARY KEY NOT NULL,
	"ownerId" integer NOT NULL,
	"fileName" varchar(200) NOT NULL,
	"mime" varchar(40) NOT NULL,
	"sizeBytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "condo_receipts" ADD CONSTRAINT "condo_receipts_ownerId_users_id_fk" FOREIGN KEY ("ownerId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;