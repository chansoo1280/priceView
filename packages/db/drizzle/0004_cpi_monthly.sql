CREATE TABLE "cpi_monthly" (
	"region" text NOT NULL,
	"month" date NOT NULL,
	"index" numeric(7, 2) NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cpi_monthly_uq" UNIQUE("region","month")
);
