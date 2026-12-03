ALTER TABLE "item_aliases" DROP CONSTRAINT "item_aliases_source_uq";--> statement-breakpoint
ALTER TABLE "items" DROP CONSTRAINT "items_name_unit_uq";--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "unit" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "unit" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "item_aliases" DROP COLUMN "source_unit";--> statement-breakpoint
ALTER TABLE "item_aliases" ADD CONSTRAINT "item_aliases_source_uq" UNIQUE("source_no","source_name");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_name_uq" UNIQUE("name");