"use client";
import Link from "next/link";
import { formatWon } from "@/lib/format";
import type { DistrictRow } from "@/lib/queries";
import { KEYS, useMarketType, useStored } from "@/lib/storage";
import { Change } from "./Change";
import { MarketTypeTabs } from "./MarketTypeTabs";
import s from "./DistrictPriceList.module.scss";

/** 25 districts + 서울 전체 for one item, cheapest first, 우리 동네 highlighted (web-plan 1-2). */
export function DistrictPriceList({ rows, groupSlug, basis }: { rows: DistrictRow[]; groupSlug: string; basis: string }) {
  const [market, setMarket] = useMarketType();
  const [home] = useStored(KEYS.district, "");
  const seoul = rows.find((r) => r.slug === "seoul")!;
  const districts = rows
    .filter((r) => r.slug !== "seoul")
    .sort((a, b) => (a.stats[market].price ?? Infinity) - (b.stats[market].price ?? Infinity));

  const row = (r: DistrictRow, extra?: string) => {
    const stat = r.stats[market];
    return (
      <li key={r.slug}>
        <Link
          href={`/${r.slug}/${groupSlug}`}
          className={`${s.row} ${extra ?? ""} ${r.slug === home ? s.home : ""}`}
          aria-current={r.slug === home ? "true" : undefined}
        >
          <span className={s.name}>
            {r.name}
            {r.slug === home && <span className={s.badge}>우리 동네</span>}
          </span>
          {stat.price === null ? (
            <span className={s.none}>조사 없음</span>
          ) : (
            <>
              <span className={s.price}>{formatWon(stat.price)}원</span>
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
      <p className={s.basis}>{basis} · 낮은 가격 순</p>
      <ul className={s.list}>
        {row(seoul, s.seoul)}
        {districts.map((r) => row(r))}
      </ul>
    </>
  );
}
