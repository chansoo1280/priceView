/**
 * priceView DB schema (docs/renewal-plan.md 1-2, 1-5).
 *
 * Layers
 * 1. Dimensions: districts, market_types, markets, items. Names are stored once here,
 *    the price table only keeps small integer ids (keeps the Neon free tier small).
 * 2. Aliases: every raw (source number, source name) pair seen in the source is mapped
 *    to one canonical market/item. This is where inconsistent keys are fixed: the same
 *    item under a new ITEM_NO, a renamed market, typos in names, etc.
 * 3. prices: cleaned weekly survey rows, one per (market, item, survey date).
 * 4. Bookkeeping: import_runs (each collection/import), rejected_rows (rows that could
 *    not be cleaned, kept with the raw values so they can be fixed and re-imported).
 * 5. Aggregates: precomputed tables the screens read (never computed per request).
 */
import { sql } from "drizzle-orm";
import { CATEGORIES } from "@priceview/shared/districts";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** Where a row came from: the OA-1170 OpenAPI or a yearly CSV from the File service. */
export const sourceKind = pgEnum("source_kind", ["api", "csv"]);

// ---------------------------------------------------------------------------
// 1. Dimensions
// ---------------------------------------------------------------------------

/** 자치구 (SGG_NM / SGG_CD). 25 rows. */
export const districts = pgTable("districts", {
  id: smallint("id").primaryKey().generatedAlwaysAsIdentity(),
  /** Source district code (SGG_CD), when the source provides one. */
  code: text("code").unique(),
  name: text("name").notNull().unique(),
  createdAt: createdAt(),
});

/** 시장 유형 (MRKT_TYPE_SE_NM): 전통시장, 대형마트 ... */
export const marketTypes = pgTable("market_types", {
  id: smallint("id").primaryKey().generatedAlwaysAsIdentity(),
  code: text("code").unique(),
  name: text("name").notNull().unique(),
  createdAt: createdAt(),
});

/** Canonical market/mart. One row per real place, however the source spelled it. */
export const markets = pgTable(
  "markets",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    districtId: smallint("district_id").references(() => districts.id),
    marketTypeId: smallint("market_type_id").references(() => marketTypes.id),
    /** Set when the collector created or matched it by a fallback rule; clear after a manual check. */
    needsReview: boolean("needs_review").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique("markets_name_district_uq").on(t.name, t.districtId).nullsNotDistinct()],
);

/**
 * Item group (품목군) shown as one icon on the home screen, e.g. 사과 = 부사, 홍로, 홍옥.
 * Filled from src/seed/itemGroups.ts (`pnpm db:seed`). `category` is the home tab the group
 * sits under, limited to the CATEGORIES keys in @priceview/shared.
 */
export const itemGroups = pgTable(
  "item_groups",
  {
    id: smallint("id").primaryKey().generatedAlwaysAsIdentity(),
    /** URL segment, e.g. "apple". */
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    /** English screen name (docs/specs/007-english-support FR-06), from the seed. */
    nameEn: text("name_en"),
    /** Japanese screen name (docs/specs/008-japanese-support), from the seed. */
    nameJa: text("name_ja"),
    /** vegetable | fruit | meat | fish | grocery | household */
    category: text("category").notNull(),
    /** Path under apps/web/public: legacy SVG (meat/egg) or Fluent Emoji flat SVG. */
    icon: text("icon").notNull(),
    sortOrder: smallint("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "item_groups_category_check",
      sql`${t.category} in (${sql.raw(CATEGORIES.map((c) => `'${c.key}'`).join(", "))})`,
    ),
  ],
);

/**
 * Canonical item (품목). `name` is the normalized source name, which already holds the
 * spec ("배(신고) 1개"). `unit` is informational only: the API fills UNIT, the CSVs leave it empty.
 */
export const items = pgTable(
  "items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    /**
     * English screen name with the spec ("Korean pear (Shingo), each"), spec 007 FR-07. NULL = not
     * translated yet: English screens show `name`, and `collect report` lists the item.
     */
    nameEn: text("name_en"),
    /** Japanese screen name (spec 008). NULL = not translated yet: Japanese screens show `name`. */
    nameJa: text("name_ja"),
    unit: text("unit"),
    /** 품목군. NULL = not grouped yet (the web shows it under "기타"). */
    groupId: smallint("group_id").references(() => itemGroups.id),
    needsReview: boolean("needs_review").notNull().default(false),
    /** Hidden items stay in the DB but are left out of aggregates and screens. */
    hidden: boolean("hidden").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique("items_name_uq").on(t.name)],
);

// ---------------------------------------------------------------------------
// 2. Aliases (raw source keys -> canonical rows)
// ---------------------------------------------------------------------------

/** How an alias was created, so automatic guesses can be reviewed. */
export const aliasMatch = pgEnum("alias_match", [
  "exact", // normalized name matched an existing canonical row
  "by_number", // name differs but the source number matched an existing alias
  "new", // nothing matched, a new canonical row was created
  "manual", // set by hand
]);

/** Raw (MRKT_MART_NO, normalized MRKT_MART_NM) -> markets.id */
export const marketAliases = pgTable(
  "market_aliases",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    sourceNo: text("source_no").notNull(),
    sourceName: text("source_name").notNull(),
    marketId: integer("market_id")
      .notNull()
      .references(() => markets.id),
    match: aliasMatch("match").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("market_aliases_source_uq").on(t.sourceNo, t.sourceName),
    index("market_aliases_market_idx").on(t.marketId),
  ],
);

/** Raw (ITEM_NO, normalized ITEM_NAME) -> items.id */
export const itemAliases = pgTable(
  "item_aliases",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    sourceNo: text("source_no").notNull(),
    sourceName: text("source_name").notNull(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    match: aliasMatch("match").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("item_aliases_source_uq").on(t.sourceNo, t.sourceName),
    index("item_aliases_item_idx").on(t.itemId),
  ],
);

// ---------------------------------------------------------------------------
// 3. Cleaned weekly prices
// ---------------------------------------------------------------------------

/** Why a price row is kept but left out of aggregates. */
export const priceFlag = pgEnum("price_flag", [
  "outlier", // far from the item's median for that month
  "manual", // excluded by hand
]);

export const prices = pgTable(
  "prices",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    marketId: integer("market_id")
      .notNull()
      .references(() => markets.id),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    /** 조사일 (CHCK_YMD). */
    surveyDate: date("survey_date", { mode: "string" }).notNull(),
    /** Price in won. */
    price: integer("price").notNull(),
    /** 비고 (remark) from the source, if any. */
    remark: text("remark"),
    /** Set => kept for reference but excluded from aggregates. */
    flag: priceFlag("flag"),
    source: sourceKind("source").notNull(),
    /** SN from the source (not unique, kept only for tracing). */
    sourceSn: text("source_sn"),
    importRunId: integer("import_run_id").references(() => importRuns.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("prices_market_item_date_uq").on(t.marketId, t.itemId, t.surveyDate),
    index("prices_item_date_idx").on(t.itemId, t.surveyDate),
    index("prices_date_idx").on(t.surveyDate),
    check("prices_price_positive", sql`${t.price} > 0`),
  ],
);

// ---------------------------------------------------------------------------
// 4. Bookkeeping
// ---------------------------------------------------------------------------

export const importKind = pgEnum("import_kind", ["api_weekly", "api_backfill", "csv"]);
export const importStatus = pgEnum("import_status", ["running", "succeeded", "completed_with_warnings", "failed"]);

export const importRuns = pgTable("import_runs", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  kind: importKind("kind").notNull(),
  /** File name for CSV, month range / districts for API. */
  detail: text("detail"),
  status: importStatus("status").notNull().default("running"),
  rowsRead: integer("rows_read").notNull().default(0),
  rowsUpserted: integer("rows_upserted").notNull().default(0),
  rowsDuplicate: integer("rows_duplicate").notNull().default(0),
  rowsRejected: integer("rows_rejected").notNull().default(0),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  stageTelemetry: jsonb("stage_telemetry"),
});

/** Rows that could not be cleaned. Raw values kept as-is so they can be fixed later. */
export const rejectedRows = pgTable(
  "rejected_rows",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    importRunId: integer("import_run_id")
      .notNull()
      .references(() => importRuns.id, { onDelete: "cascade" }),
    /** Machine-readable reason, e.g. missing_price, bad_date, missing_item. */
    reason: text("reason").notNull(),
    raw: jsonb("raw").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("rejected_rows_run_idx").on(t.importRunId), index("rejected_rows_reason_idx").on(t.reason)],
);

// ---------------------------------------------------------------------------
// 5. Precomputed aggregates for screens
// ---------------------------------------------------------------------------

/**
 * Monthly price per item, recomputed after every collection.
 * district_id / market_type_id NULL = "all" (전체). NULLS NOT DISTINCT keeps one row per scope.
 * Up to 2024 the source only has the last survey of each month; from 2025 every week.
 */
export const aggMonthlyPrices = pgTable(
  "agg_monthly_prices",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    /** First day of the month. */
    month: date("month", { mode: "string" }).notNull(),
    districtId: smallint("district_id").references(() => districts.id),
    marketTypeId: smallint("market_type_id").references(() => marketTypes.id),
    avgPrice: numeric("avg_price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    minPrice: integer("min_price").notNull(),
    maxPrice: integer("max_price").notNull(),
    sampleCount: integer("sample_count").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("agg_monthly_prices_uq")
      .on(t.itemId, t.month, t.districtId, t.marketTypeId)
      .nullsNotDistinct(),
    index("agg_monthly_prices_month_idx").on(t.month),
  ],
);

/**
 * Weekly price per item (2025 onward, when every week is surveyed).
 * `week` = Monday of the survey week. Same NULL = "all" convention.
 */
export const aggWeeklyPrices = pgTable(
  "agg_weekly_prices",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    week: date("week", { mode: "string" }).notNull(),
    districtId: smallint("district_id").references(() => districts.id),
    marketTypeId: smallint("market_type_id").references(() => marketTypes.id),
    avgPrice: numeric("avg_price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    minPrice: integer("min_price").notNull(),
    maxPrice: integer("max_price").notNull(),
    sampleCount: integer("sample_count").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("agg_weekly_prices_uq").on(t.itemId, t.week, t.districtId, t.marketTypeId).nullsNotDistinct(),
    index("agg_weekly_prices_week_idx").on(t.week),
  ],
);

// ---------------------------------------------------------------------------
// 6. Outside indicators
// ---------------------------------------------------------------------------

/**
 * Monthly consumer price index (2020=100) from KOSIS (통계청 시도별 소비자물가지수), for the
 * one line on the home screen. `region` is the KOSIS region name, e.g. "서울특별시".
 * Fetched by the weekly collection; the latest month is usually the one before last.
 */
export const cpiMonthly = pgTable(
  "cpi_monthly",
  {
    region: text("region").notNull(),
    /** First day of the month. */
    month: date("month", { mode: "string" }).notNull(),
    index: numeric("index", { precision: 7, scale: 2, mode: "number" }).notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("cpi_monthly_uq").on(t.region, t.month)],
);

// Append one revision per change. The highest committed id is the current policy.
export const androidPolicies = pgTable("android_policies", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  minimumVersionCode: integer("minimum_version_code").notNull(),
  latestVersionCode: integer("latest_version_code").notNull(),
  latestVersionName: text("latest_version_name").notNull(),
  mode: text("mode").notNull(),
  actor: text("actor").notNull().default(sql`current_user`),
  reason: text("reason").notNull(),
  createdAt: createdAt(),
}, (t) => [
  check("policy_codes", sql`${t.minimumVersionCode} > 0 and ${t.minimumVersionCode} <= ${t.latestVersionCode}`),
  check("policy_mode", sql`${t.mode} in ('off', 'recommend', 'enforce')`),
  check("policy_text", sql`trim(${t.latestVersionName}) <> '' and trim(${t.reason}) <> '' and trim(${t.actor}) <> ''`),
]);
