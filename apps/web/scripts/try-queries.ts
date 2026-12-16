// Manual check of entities/price (index.server) against Neon: pnpm try-queries
const q = await import("@/entities/price/index.server");
console.log("basis", await q.getBasis());
const cat = await q.getCatalog();
console.log("groups", cat.groups.length, "items", cat.groups.flatMap((g) => g.items).length, cat.categories.map((c) => `${c.name}:${c.groups.length}`).join(" "));
const home = await q.getHome("mapo");
console.log("mapo home", home.up, home.down, home.cheap.map((m) => `${m.name} ${m.stat.usualPct}% n${m.stat.n}`), home.pricey.map((m) => `${m.name} ${m.stat.usualPct}%`));
const seoul = await q.getHome("seoul");
console.log("seoul home", seoul.up, seoul.down, seoul.cheap.map((m) => `${m.name} ${m.stat.usualPct}%`), seoul.pricey.map((m) => `${m.name} ${m.stat.usualPct}%`));
const g = await q.getGroupDetail("mapo", "apple");
console.log("apple", g?.partialMonth, JSON.stringify(g?.items[0], null, 0));
const d = await q.getItemByDistricts(g!.items[0]!.id);
console.log(d?.rows.slice(0, 4).map((r) => `${r.name} ${r.stats.all.price} ${r.stats.all.pct}`));
export {};
