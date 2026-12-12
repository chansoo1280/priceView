ALTER TYPE "public"."import_status" ADD VALUE 'completed_with_warnings' BEFORE 'failed';--> statement-breakpoint
ALTER TABLE "import_runs" ADD COLUMN "stage_telemetry" jsonb;