// Manual check of lib/queries.ts against Neon: pnpm try-queries
const q = await import("../lib/queries.ts");
console.log("basis", await q.getBasis());
const cat = await q.getCatalog();
console.log("groups", cat.groups.length, "items", cat.groups.flatMap((g) => g.items).length, cat.categories.map((c) => `${c.name}:${c.groups.length}`).join(" "));
const home = await q.getHome("mapo");
console.log("mapo home", home.up, home.down, home.risers.map((m) => `${m.name} ${m.stat.pct}% n${m.stat.n}`), home.fallers.map((m) => `${m.name} ${m.stat.pct}%`));
const seoul = await q.getHome("seoul");
console.log("seoul home", seoul.up, seoul.down, seoul.risers.map((m) => `${m.name} ${m.stat.pct}%`), seoul.fallers.map((m) => `${m.name} ${m.stat.pct}%`));
const g = await q.getGroupDetail("mapo", "apple");
console.log("apple", g?.partialMonth, JSON.stringify(g?.items[0], null, 0));
const d = await q.getItemByDistricts(g!.items[0]!.id);
console.log(d?.rows.slice(0, 4).map((r) => `${r.name} ${r.stats.all.price} ${r.stats.all.pct}`));
export {};
