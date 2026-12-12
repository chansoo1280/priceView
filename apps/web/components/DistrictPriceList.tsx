"use client";
import Link from "next/link";
import { cx } from "@/shared/lib/cx";
import { formatWon } from "@/shared/lib/format";
import type { DistrictRow } from "@/entities/price";
import { KEYS, useMarketType, useStored } from "@/shared/lib/storage";
import { Change } from "./Change";
import { MarketTypeTabs } from "./MarketTypeTabs";

/** 25 districts + 서울 전체 for one item, cheapest first, 우리 동네 highlighted (web-plan 1-2). */
export function DistrictPriceList({ rows, groupSlug, basis }: { rows: DistrictRow[]; groupSlug: string; basis: string }) {
  const [market, setMarket] = useMarketType();
  const [home] = useStored(KEYS.district, "");
  const seoul = rows.find((r) => r.slug === "seoul")!;
  const districts = rows
    .filter((r) => r.slug !== "seoul")
    .sort((a, b) => (a.stats[market].price ?? Infinity) - (b.stats[market].price ?? Infinity));

  const row = (r: DistrictRow) => {
    const stat = r.stats[market];
    const isHome = r.slug === home;
    return (
      <li key={r.slug}>
        <Link
          href={`/${r.slug}/${groupSlug}`}
          className={cx(
            "grid min-h-12.5 grid-cols-[1fr_auto_72px] items-center gap-2.5 px-4.5 py-2 text-16 [&>:last-child]:text-right",
            r.slug === "seoul" && "font-semibold",
            isHome ? "bg-white shadow-[inset_4px_0_0_var(--color-active)]" : r.slug === "seoul" && "bg-white/45",
          )}
          aria-current={isHome ? "true" : undefined}
        >
          <span className="flex items-center gap-1.5">
            {r.name}
            {isHome && (
              <span className="rounded-badge bg-active px-1.75 py-px text-11 font-semibold text-on-active">우리 동네</span>
            )}
          </span>
          {stat.price === null ? (
            <span className="col-[2/4] text-14 text-muted">조사 없음</span>
          ) : (
            <>
              <span className="font-semibold">{formatWon(stat.price)}원</span>
              <Change stat={stat} compact />
            </>
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      <MarketTypeTabs value={market} onChange={setMarket} />
      <p className="px-5 pb-2.5 text-13 text-muted">{basis} · 낮은 가격 순</p>
      <ul className="mx-4 mb-10 divide-y divide-divider overflow-hidden rounded-card shadow-raised">
        {row(seoul)}
        {districts.map((r) => row(r))}
      </ul>
    </>
  );
}
