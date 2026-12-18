CREATE TABLE "android_policies" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "android_policies_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"minimum_version_code" integer NOT NULL,
	"latest_version_code" integer NOT NULL,
	"latest_version_name" text NOT NULL,
	"mode" text NOT NULL,
	"actor" text DEFAULT current_user NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "policy_codes" CHECK ("android_policies"."minimum_version_code" > 0 and "android_policies"."minimum_version_code" <= "android_policies"."latest_version_code"),
	CONSTRAINT "policy_mode" CHECK ("android_policies"."mode" in ('off', 'recommend', 'enforce')),
	CONSTRAINT "policy_text" CHECK (trim("android_policies"."latest_version_name") <> '' and trim("android_policies"."reason") <> '' and trim("android_policies"."actor") <> '')
);
