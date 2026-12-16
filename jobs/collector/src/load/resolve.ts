import {
  districts,
  itemAliases,
  items,
  marketAliases,
  markets,
  marketTypes,
  type PoolDb,
} from "@priceview/db";
import { eq } from "drizzle-orm";
import type { CleanRow } from "../clean/clean.ts";
import { markStage, endStage, addCounter, incrementCounter, createTelemetryContext } from "../telemetry.ts";

type Match = "exact" | "by_number" | "new";

/**
 * Maps source keys to canonical ids, creating rows as needed.
 * Dimension tables are small (hundreds of rows), so everything is cached in memory.
 *
 * Market: alias(no, name) -> same name in the same district -> same number with another
 *         name in the same district (by_number, needs review) -> new market.
 * Item:   alias(no, name) -> same name -> same number with another name
 *         (by_number, needs review) -> new item. UNIT is not part of the key
 *         (the API fills it, the CSVs do not); the name already carries the spec.
 * A wrong automatic match is fixed by editing the alias row (match = 'manual').
 */
export class Resolver {
  private districtByName = new Map<string, number>();
  private typeByName = new Map<string, number>();
  private marketAlias = new Map<string, number>();
  private marketByNameDistrict = new Map<string, number>();
  private marketsByNoDistrict = new Map<string, number>();
  private itemAlias = new Map<string, number>();
  private itemByName = new Map<string, number>();
  private itemsByNo = new Map<string, number>();

  // Telemetry counters
  readonly created = {
    markets: 0,
    items: 0,
    byNumber: 0, // legacy: total by_number matches (market + item)
    market_exact: 0,
    market_by_number: 0,
    market_new: 0,
    item_exact: 0,
    item_by_number: 0,
    item_new: 0,
    districts_created: 0,
    market_types_created: 0,
  };

  private constructor(private db: PoolDb) {}

  static async load(db: PoolDb) {
    const telemetryCtx = createTelemetryContext();
    telemetryCtx.markStage("resolve");

    const r = new Resolver(db);
    for (const d of await db.select().from(districts)) r.districtByName.set(d.name, d.id);
    for (const t of await db.select().from(marketTypes)) r.typeByName.set(t.name, t.id);
    const marketRows = await db.select().from(markets);
    const marketDistrict = new Map(marketRows.map((m) => [m.id, m.districtId]));
    for (const m of marketRows) r.marketByNameDistrict.set(`${m.name}|${m.districtId}`, m.id);
    for (const a of await db.select().from(marketAliases)) {
      r.marketAlias.set(`${a.sourceNo}|${a.sourceName}`, a.marketId);
      r.marketsByNoDistrict.set(`${a.sourceNo}|${marketDistrict.get(a.marketId)}`, a.marketId);
    }
    for (const i of await db.select().from(items)) r.itemByName.set(i.name, i.id);
    for (const a of await db.select().from(itemAliases)) {
      r.itemAlias.set(`${a.sourceNo}|${a.sourceName}`, a.itemId);
      r.itemsByNo.set(a.sourceNo, a.itemId);
    }

    telemetryCtx.endStage();
    return r;
  }

  private async district(row: CleanRow): Promise<number | null> {
    if (!row.districtName) return null;
    const hit = this.districtByName.get(row.districtName);
    if (hit) return hit;
    const [d] = await this.db
      .insert(districts)
      .values({ name: row.districtName, code: row.districtCode })
      .onConflictDoUpdate({ target: districts.name, set: { name: row.districtName } })
      .returning({ id: districts.id });
    this.districtByName.set(row.districtName, d!.id);
    this.created.districts_created++;
    return d!.id;
  }

  private async marketType(row: CleanRow): Promise<number | null> {
    if (!row.marketTypeName) return null;
    const hit = this.typeByName.get(row.marketTypeName);
    if (hit) return hit;
    const [t] = await this.db
      .insert(marketTypes)
      .values({ name: row.marketTypeName, code: row.marketTypeCode })
      .onConflictDoUpdate({ target: marketTypes.name, set: { name: row.marketTypeName } })
      .returning({ id: marketTypes.id });
    this.typeByName.set(row.marketTypeName, t!.id);
    this.created.market_types_created++;
    return t!.id;
  }

  async market(row: CleanRow): Promise<number> {
    const aliasKey = `${row.marketNo}|${row.marketName}`;
    const hit = this.marketAlias.get(aliasKey);
    if (hit) {
      this.created.market_exact++;
      return hit;
    }

    const districtId = await this.district(row);
    const marketTypeId = await this.marketType(row);
    let match: Match = "exact";
    let id = this.marketByNameDistrict.get(`${row.marketName}|${districtId}`);
    if (!id) {
      id = this.marketsByNoDistrict.get(`${row.marketNo}|${districtId}`);
      if (id) {
        match = "by_number";
        this.created.market_by_number++;
        this.created.byNumber++; // legacy counter
        await this.db.update(markets).set({ needsReview: true }).where(eq(markets.id, id));
      }
    }
    if (!id) {
      match = "new";
      const [m] = await this.db
        .insert(markets)
        .values({ name: row.marketName, districtId, marketTypeId })
        .returning({ id: markets.id });
      id = m!.id;
      this.created.markets++;
      this.created.market_new++;
      this.marketByNameDistrict.set(`${row.marketName}|${districtId}`, id);
    }
    await this.db
      .insert(marketAliases)
      .values({ sourceNo: row.marketNo, sourceName: row.marketName, marketId: id, match })
      .onConflictDoNothing();
    this.marketAlias.set(aliasKey, id);
    this.marketsByNoDistrict.set(`${row.marketNo}|${districtId}`, id);
    return id;
  }

  async item(row: CleanRow): Promise<number> {
    const aliasKey = `${row.itemNo}|${row.itemName}`;
    const hit = this.itemAlias.get(aliasKey);
    if (hit) {
      this.created.item_exact++;
      return hit;
    }

    let match: Match = "exact";
    let id = this.itemByName.get(row.itemName);
    if (!id) {
      id = this.itemsByNo.get(row.itemNo);
      if (id) {
        match = "by_number";
        this.created.item_by_number++;
        this.created.byNumber++; // legacy counter
        await this.db.update(items).set({ needsReview: true }).where(eq(items.id, id));
      }
    }
    if (!id) {
      match = "new";
      const [i] = await this.db
        .insert(items)
        .values({ name: row.itemName, unit: row.unit || null })
        .returning({ id: items.id });
      id = i!.id;
      this.created.items++;
      this.created.item_new++;
      this.itemByName.set(row.itemName, id);
    }
    await this.db
      .insert(itemAliases)
      .values({ sourceNo: row.itemNo, sourceName: row.itemName, itemId: id, match })
      .onConflictDoNothing();
    this.itemAlias.set(aliasKey, id);
    this.itemsByNo.set(row.itemNo, id);
    return id;
  }

  /** Get telemetry counters for this resolver instance */
  getTelemetry() {
    return {
      market: {
        exact: this.created.market_exact,
        by_number: this.created.market_by_number,
        new: this.created.market_new,
        manual: 0,
      },
      item: {
        exact: this.created.item_exact,
        by_number: this.created.item_by_number,
        new: this.created.item_new,
        manual: 0,
      },
      districts_created: this.created.districts_created,
      market_types_created: this.created.market_types_created,
    };
  }
}