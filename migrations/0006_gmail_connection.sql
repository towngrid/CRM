CREATE TABLE "gmail_connection" (
	"key" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"refresh_token_encrypted" text NOT NULL,
	"scopes" text,
	"connected_by_user_id" varchar,
	"connected_at" timestamp DEFAULT now() NOT NULL,
	"last_history_id" text,
	"last_checked_at" timestamp,
	"last_error" text,
	"test_thread_ids" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_sequence_logs" ADD COLUMN "gmail_message_id" text;--> statement-breakpoint
ALTER TABLE "email_sequence_logs" ADD COLUMN "gmail_thread_id" text;--> statement-breakpoint
ALTER TABLE "inbox_messages" ADD COLUMN "gmail_message_id" text;--> statement-breakpoint
ALTER TABLE "inbox_messages" ADD COLUMN "gmail_thread_id" text;--> statement-breakpoint
ALTER TABLE "inbox_messages" ADD CONSTRAINT "inbox_messages_gmail_message_id_unique" UNIQUE("gmail_message_id");--> statement-breakpoint
-- Nov 30 (Seann): being on delivery apps no longer earns points (poor ordering prospects, still Get Seen prospects). Saved values for these lines are replaced; new line no_online_ordering uses its starting value (+25).
UPDATE "score_points" SET "points" = 0, "updated_at" = now() WHERE "key" IN ('apps_no_own_ordering', 'order_button_to_apps', 'slice');
