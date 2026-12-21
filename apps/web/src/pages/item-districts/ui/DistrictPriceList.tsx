"use client";
import Link from "next/link";
import { cx } from "@/shared/lib/cx";
import { useI18n } from "@/shared/i18n";
import { formatPrice } from "@/shared/lib/format";
import { Change, type DistrictRow } from "@/entities/price";
import { MarketTypeTabs, useMarketType } from "@/features/market-type-select";
import { KEYS, useStored } from "@/shared/lib/storage";

/** 25 districts + 서울 전체 for one item, cheapest first, 우리 동네 highlighted (web-plan 1-2). */
export function DistrictPriceList({ rows, groupSlug, basis }: { rows: DistrictRow[]; groupSlug: string; basis: string }) {
  const { lang, t, path } = useI18n();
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
          href={path(`/${r.slug}/${groupSlug}`)}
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
              <span className="rounded-badge bg-active px-1.75 py-px text-11 font-semibold text-on-active">{t.common.myDistrict}</span>
            )}
          </span>
          {stat.price === null ? (
            <span className="col-[2/4] text-14 text-muted">{t.common.noSurvey}</span>
          ) : (
            <>
              <span className="font-semibold">{formatPrice(stat.price, lang)}</span>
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
      <p className="px-5 pb-2.5 text-13 text-muted">{basis} · {t.itemDistricts.sortNote}</p>
      <ul className="mx-4 mb-10 divide-y divide-divider overflow-hidden rounded-card shadow-raised">
        {row(seoul)}
        {districts.map((r) => row(r))}
      </ul>
    </>
  );
}
