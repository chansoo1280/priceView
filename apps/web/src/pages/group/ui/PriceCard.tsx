"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/shared/i18n";
import { formatWon } from "@/shared/lib/format";
import { Change, type MonthPoint, type Stat } from "@/entities/price";
import { Card } from "@/shared/ui/card";
import { UsualLine } from "./UsualLine";
import { Spinner } from "@/shared/ui/spinner";

const PriceChart = dynamic(() => import("./PriceChart"), {
  ssr: false,
  loading: () => <div className="h-50" />,
});

type Props = {
  itemId: number;
  name: string;
  stat: Stat;
  months: MonthPoint[];
  seoulMonths: MonthPoint[] | null;
  partialMonth: string | null;
  districtsHref: string;
};

/** One item: 4-week average, change, vs usual / last year, "구별 가격 보기", 12-month chart when opened. */
export function PriceCard({ itemId, name, stat, months, seoulMonths, partialMonth, districtsHref }: Props) {
  const { lang, t } = useI18n();
  // "원" after the number in Korean, "₩" before it in English, "ウォン" after it in Japanese.
  const [unitBefore, unitAfter] = t.price.won("\u0000").split("\u0000");
  const [open, setOpen] = useState(false);
  const hasPrice = stat.price !== null;
  const hasMonths = months.some((m) => m.price !== null);
  return (
    <Card id={`item-${itemId}`} className="scroll-mt-[calc(76px+var(--sat))]" variant="default" padding="none" interactive as="article">
      <button
        type="button"
        className="flex min-h-24 w-full items-center gap-2 bg-transparent px-5 pt-4 pb-2 text-left text-ink disabled:cursor-default"
        onClick={() => hasMonths && setOpen(!open)}
        aria-expanded={hasMonths ? open : undefined}
        disabled={!hasMonths}
      >
        <h2 className="mr-auto max-w-[55%] text-20 font-bold max-[359px]:text-17">{name}</h2>
        <div className="flex flex-col items-end gap-1 text-15">
          {hasPrice ? (
            <>
              <strong className="text-22 font-semibold">
                {unitBefore && <span className="mr-px text-16 font-normal">{unitBefore}</span>}
                {formatWon(stat.price!, lang)}
                {unitAfter && <span className="ml-px text-16 font-normal">{unitAfter}</span>}
              </strong>
              <Change stat={stat} />
              <UsualLine stat={stat} />
            </>
          ) : (
            <strong className="text-17 font-medium text-muted">{t.common.noSurvey}</strong>
          )}
        </div>
        {hasMonths && (
          <img className="flex-none" src={open ? "/icons/minus.svg" : "/icons/plus.svg"} alt="" width={24} height={24} />
        )}
      </button>
      {open && (
        <div className="px-2 [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none">
          <PriceChart points={months} seoul={seoulMonths} partialMonth={partialMonth} />
          <p className="px-3 pb-1 text-right text-12 text-muted">
            {t.group.chartNote(!!seoulMonths, !!partialMonth)}
          </p>
        </div>
      )}
      <Link href={districtsHref} prefetch={false} className="block px-5 pt-1 pb-3.5 text-right text-14 text-muted">
        {t.group.byDistrict}
      </Link>
    </Card>
  );
}
