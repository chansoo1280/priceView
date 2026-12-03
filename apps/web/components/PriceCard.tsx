"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { formatWon } from "@/lib/format";
import type { MonthPoint, Stat } from "@/lib/queries";
import { Change } from "./Change";
import s from "./PriceCard.module.scss";

const PriceChart = dynamic(() => import("./PriceChart"), {
  ssr: false,
  loading: () => <div className={s.chartLoading} />,
});

type Props = {
  name: string;
  stat: Stat;
  months: MonthPoint[];
  partialMonth: string | null;
  districtsHref: string;
};

/** One item: 4-week average, change, "구별 가격 보기", 6-month chart when opened (legacy PriceCard). */
export function PriceCard({ name, stat, months, partialMonth, districtsHref }: Props) {
  const [open, setOpen] = useState(false);
  const hasPrice = stat.price !== null;
  const hasMonths = months.some((m) => m.price !== null);
  return (
    <article className={s.card}>
      <button
        type="button"
        className={s.head}
        onClick={() => hasMonths && setOpen(!open)}
        aria-expanded={hasMonths ? open : undefined}
        disabled={!hasMonths}
      >
        <h2 className={s.name}>{name}</h2>
        <div className={s.values}>
          {hasPrice ? (
            <>
              <strong className={s.price}>
                {formatWon(stat.price!)}
                <span className={s.won}>원</span>
              </strong>
              <Change stat={stat} />
            </>
          ) : (
            <strong className={s.empty}>조사 없음</strong>
          )}
        </div>
        {hasMonths && (
          <img className={s.toggle} src={open ? "/icons/minus.svg" : "/icons/plus.svg"} alt="" width={24} height={24} />
        )}
      </button>
      {open && (
        <div className={s.chart}>
          <PriceChart points={months} partialMonth={partialMonth} />
          <p className={s.chartNote}>
            최근 6개월 월평균{partialMonth ? " · 이번 달은 집계 중" : ""}
          </p>
        </div>
      )}
      <Link href={districtsHref} className={s.more}>
        구별 가격 보기 ›
      </Link>
    </article>
  );
}
