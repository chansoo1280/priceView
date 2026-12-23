import type { MarketKey } from "@priceview/shared/districts";
import type { DistrictRow } from "@/entities/price";

/** Compare like with like: the Seoul aggregate is supplied, not a mean of district means. */
export function districtComparison(rows: DistrictRow[], market: MarketKey, home: string) {
  const seoul = rows.find((row) => row.slug === "seoul");
  const districts = rows.filter((row) => row.slug !== "seoul").sort((a, b) => {
    const x = a.stats[market].price, y = b.stats[market].price;
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return x - y;
  });
  const prices = districts.flatMap((row) => row.stats[market].price ?? []);
  return { seoul, homeRow: districts.find((row) => row.slug === home), districts, axis: priceAxis(prices) };
}

/** Integer won only. Null axis means no positive range to draw (including all-zero data). */
export function priceAxis(prices: number[]) {
  const peak = Math.max(0, ...prices);
  if (peak === 0) return null;
  const rough = Math.max(1, peak / 3);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((value) => value >= rough)!;
  const intervals = Math.ceil(peak / step);
  return { max: intervals * step, ticks: Array.from({ length: intervals + 1 }, (_, i) => i * step) };
}
