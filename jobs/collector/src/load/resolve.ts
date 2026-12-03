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

type Match = "exact" | "by_number" | "new";

/**
 * Maps source keys to canonical ids, creating rows as needed.
 * Dimension tables are small (hundreds of rows), so everything is cached in memory.
 *
 * Market: alias(no, name) -> same name in the same district -> same number with another
 *         name in the same district (by_number, needs review) -> new market.
 * Item:   alias(no, name, unit) -> same name and unit -> same number with another
 *         name/unit (by_number, needs review) -> new item.
 * A wrong automatic match is fixed by editing the alias row (match = 'manual').
 */
export class Resolver {
  private districtByName = new Map<string, number>();
  private typeByName = new Map<string, number>();
  private marketAlias = new Map<string, number>();
  private marketByNameDistrict = new Map<string, number>();
  private marketsByNoDistrict = new Map<string, number>();
  private itemAlias = new Map<string, number>();
  private itemByNameUnit = new Map<string, number>();
  private itemsByNo = new Map<string, number>();
  readonly created = { markets: 0, items: 0, byNumber: 0 };

  private constructor(private db: PoolDb) {}

  static async load(db: PoolDb) {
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
    for (const i of await db.select().from(items)) r.itemByNameUnit.set(`${i.name}|${i.unit}`, i.id);
    for (const a of await db.select().from(itemAliases)) {
      r.itemAlias.set(`${a.sourceNo}|${a.sourceName}|${a.sourceUnit}`, a.itemId);
      r.itemsByNo.set(a.sourceNo, a.itemId);
    }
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
    return t!.id;
  }

  async market(row: CleanRow): Promise<number> {
    const aliasKey = `${row.marketNo}|${row.marketName}`;
    const hit = this.marketAlias.get(aliasKey);
    if (hit) return hit;

    const districtId = await this.district(row);
    const marketTypeId = await this.marketType(row);
    let match: Match = "exact";
    let id = this.marketByNameDistrict.get(`${row.marketName}|${districtId}`);
    if (!id) {
      id = this.marketsByNoDistrict.get(`${row.marketNo}|${districtId}`);
      if (id) {
        match = "by_number";
        this.created.byNumber++;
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
    const aliasKey = `${row.itemNo}|${row.itemName}|${row.unit}`;
    const hit = this.itemAlias.get(aliasKey);
    if (hit) return hit;

    let match: Match = "exact";
    let id = this.itemByNameUnit.get(`${row.itemName}|${row.unit}`);
    if (!id) {
      id = this.itemsByNo.get(row.itemNo);
      if (id) {
        match = "by_number";
        this.created.byNumber++;
        await this.db.update(items).set({ needsReview: true }).where(eq(items.id, id));
      }
    }
    if (!id) {
      match = "new";
      const [i] = await this.db
        .insert(items)
        .values({ name: row.itemName, unit: row.unit })
        .returning({ id: items.id });
      id = i!.id;
      this.created.items++;
      this.itemByNameUnit.set(`${row.itemName}|${row.unit}`, id);
    }
    await this.db
      .insert(itemAliases)
      .values({ sourceNo: row.itemNo, sourceName: row.itemName, sourceUnit: row.unit, itemId: id, match })
      .onConflictDoNothing();
    this.itemAlias.set(aliasKey, id);
    this.itemsByNo.set(row.itemNo, id);
    return id;
  }
}
