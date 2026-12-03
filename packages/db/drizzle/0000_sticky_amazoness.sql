CREATE TYPE "public"."alias_match" AS ENUM('exact', 'by_number', 'new', 'manual');--> statement-breakpoint
CREATE TYPE "public"."import_kind" AS ENUM('api_weekly', 'api_backfill', 'csv');--> statement-breakpoint
CREATE TYPE "public"."import_status" AS ENUM('running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."price_flag" AS ENUM('outlier', 'manual');--> statement-breakpoint
CREATE TYPE "public"."source_kind" AS ENUM('api', 'csv');--> statement-breakpoint
CREATE TABLE "agg_monthly_prices" (
	"item_id" integer NOT NULL,
	"month" date NOT NULL,
	"district_id" smallint,
	"market_type_id" smallint,
	"avg_price" numeric(12, 2) NOT NULL,
	"min_price" integer NOT NULL,
	"max_price" integer NOT NULL,
	"sample_count" integer NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agg_monthly_prices_uq" UNIQUE NULLS NOT DISTINCT("item_id","month","district_id","market_type_id")
);
--> statement-breakpoint
CREATE TABLE "agg_weekly_prices" (
	"item_id" integer NOT NULL,
	"week" date NOT NULL,
	"district_id" smallint,
	"market_type_id" smallint,
	"avg_price" numeric(12, 2) NOT NULL,
	"min_price" integer NOT NULL,
	"max_price" integer NOT NULL,
	"sample_count" integer NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agg_weekly_prices_uq" UNIQUE NULLS NOT DISTINCT("item_id","week","district_id","market_type_id")
);
--> statement-breakpoint
CREATE TABLE "districts" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "districts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"code" text,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "districts_code_unique" UNIQUE("code"),
	CONSTRAINT "districts_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "import_runs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "import_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" "import_kind" NOT NULL,
	"detail" text,
	"status" "import_status" DEFAULT 'running' NOT NULL,
	"rows_read" integer DEFAULT 0 NOT NULL,
	"rows_upserted" integer DEFAULT 0 NOT NULL,
	"rows_duplicate" integer DEFAULT 0 NOT NULL,
	"rows_rejected" integer DEFAULT 0 NOT NULL,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "item_aliases" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "item_aliases_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source_no" text NOT NULL,
	"source_name" text NOT NULL,
	"source_unit" text DEFAULT '' NOT NULL,
	"item_id" integer NOT NULL,
	"match" "alias_match" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_aliases_source_uq" UNIQUE("source_no","source_name","source_unit")
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"category" text,
	"needs_review" boolean DEFAULT false NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "items_name_unit_uq" UNIQUE("name","unit")
);
--> statement-breakpoint
CREATE TABLE "market_aliases" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "market_aliases_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source_no" text NOT NULL,
	"source_name" text NOT NULL,
	"market_id" integer NOT NULL,
	"match" "alias_match" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_aliases_source_uq" UNIQUE("source_no","source_name")
);
--> statement-breakpoint
CREATE TABLE "market_types" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "market_types_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"code" text,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_types_code_unique" UNIQUE("code"),
	CONSTRAINT "market_types_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "markets" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "markets_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"district_id" smallint,
	"market_type_id" smallint,
	"needs_review" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "markets_name_district_uq" UNIQUE NULLS NOT DISTINCT("name","district_id")
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "prices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"market_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"survey_date" date NOT NULL,
	"price" integer NOT NULL,
	"remark" text,
	"flag" "price_flag",
	"source" "source_kind" NOT NULL,
	"source_sn" text,
	"import_run_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prices_market_item_date_uq" UNIQUE("market_id","item_id","survey_date"),
	CONSTRAINT "prices_price_positive" CHECK ("prices"."price" > 0)
);
--> statement-breakpoint
CREATE TABLE "rejected_rows" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rejected_rows_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"import_run_id" integer NOT NULL,
	"reason" text NOT NULL,
	"raw" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agg_monthly_prices" ADD CONSTRAINT "agg_monthly_prices_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agg_monthly_prices" ADD CONSTRAINT "agg_monthly_prices_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agg_monthly_prices" ADD CONSTRAINT "agg_monthly_prices_market_type_id_market_types_id_fk" FOREIGN KEY ("market_type_id") REFERENCES "public"."market_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agg_weekly_prices" ADD CONSTRAINT "agg_weekly_prices_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agg_weekly_prices" ADD CONSTRAINT "agg_weekly_prices_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agg_weekly_prices" ADD CONSTRAINT "agg_weekly_prices_market_type_id_market_types_id_fk" FOREIGN KEY ("market_type_id") REFERENCES "public"."market_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_aliases" ADD CONSTRAINT "item_aliases_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_aliases" ADD CONSTRAINT "market_aliases_market_id_markets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."markets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "markets" ADD CONSTRAINT "markets_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "markets" ADD CONSTRAINT "markets_market_type_id_market_types_id_fk" FOREIGN KEY ("market_type_id") REFERENCES "public"."market_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_market_id_markets_id_fk" FOREIGN KEY ("market_id") REFERENCES "public"."markets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_import_run_id_import_runs_id_fk" FOREIGN KEY ("import_run_id") REFERENCES "public"."import_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rejected_rows" ADD CONSTRAINT "rejected_rows_import_run_id_import_runs_id_fk" FOREIGN KEY ("import_run_id") REFERENCES "public"."import_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agg_monthly_prices_month_idx" ON "agg_monthly_prices" USING btree ("month");--> statement-breakpoint
CREATE INDEX "agg_weekly_prices_week_idx" ON "agg_weekly_prices" USING btree ("week");--> statement-breakpoint
CREATE INDEX "item_aliases_item_idx" ON "item_aliases" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "market_aliases_market_idx" ON "market_aliases" USING btree ("market_id");--> statement-breakpoint
CREATE INDEX "prices_item_date_idx" ON "prices" USING btree ("item_id","survey_date");--> statement-breakpoint
CREATE INDEX "prices_date_idx" ON "prices" USING btree ("survey_date");--> statement-breakpoint
CREATE INDEX "rejected_rows_run_idx" ON "rejected_rows" USING btree ("import_run_id");--> statement-breakpoint
CREATE INDEX "rejected_rows_reason_idx" ON "rejected_rows" USING btree ("reason");