"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { CSSProperties } from "react";
import type { MarketKey } from "@priceview/shared/districts";
import { Change, WINDOW_WEEKS, type DistrictRow } from "@/entities/price";
import { MarketTypeTabs, useMarketType } from "@/features/market-type-select";
import { useI18n } from "@/shared/i18n";
import { cx } from "@/shared/lib/cx";
import { formatPrice, formatWon } from "@/shared/lib/format";
import { KEYS, useStored } from "@/shared/lib/storage";
import { districtComparison } from "../model/comparison";

function Summary({ row, market, href, active }: { row: DistrictRow; market: MarketKey; href: string; active?: boolean }) {
  const { t, lang } = useI18n();
  const stat = row.stats[market];
  return (
    <Link href={href} prefetch={false} className={cx("min-w-0 rounded-popover border border-line px-3 py-2.5 text-ink-strong focus-visible:outline-2 focus-visible:outline-offset-2",
      active ? "bg-surface" : "bg-white")}>
      <span className="flex items-center gap-1.5 text-14 font-semibold [overflow-wrap:anywhere]">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0">
          {active
            ? <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>
            : <><path d="m3 9 9-6 9 6M4 10h16M6 11v7m6-7v7m6-7v7M3 21h18" /></>}
        </svg>
        {row.name}
      </span>
      {stat.price === null ? <span className="mt-1 block text-14">{t.common.noSurvey}</span> : (
        <span className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
          <strong className="text-20 leading-tight">{formatPrice(stat.price, lang)}</strong>
          <span className="text-13 [&_.text-up]:text-[color-mix(in_srgb,var(--color-up)_85%,var(--color-ink-strong))] [&_.text-muted]:text-ink"><Change stat={stat} compact /></span>
        </span>
      )}
    </Link>
  );
}

type Props = { rows: DistrictRow[]; groupSlug: string; basis: string };

export function DistrictPriceListFromUrl(props: Props) {
  const params = useSearchParams();
  const districts = params?.getAll("gu");
  return <DistrictPriceList {...props} viewedDistrict={districts?.length === 1 ? districts[0] : null} />;
}

export function DistrictPriceList({ rows, groupSlug, basis, viewedDistrict }: Props & { viewedDistrict?: string | null }) {
  const { lang, t, path } = useI18n();
  const [market, setMarket] = useMarketType();
  const [home] = useStored(KEYS.district, "");
  const { seoul, selectedRow, districts, axis } = districtComparison(rows, market, home, viewedDistrict);
  const href = (row: DistrictRow) => path(`/${row.slug}/${groupSlug}`);
  // Reserve the longest numeric label plus its localized currency unit. Every row and the axis
  // then use the same available width, even when one price has an extra digit.
  const maxDigits = Math.max(1, ...districts.map((row) => formatWon(row.stats[market].price ?? 0, lang).length));
  const labelSpace = `calc(${maxDigits}ch + ${lang === "ja" ? "3em" : "1em"} + 5px)`;
  return (
    <>
      <MarketTypeTabs value={market} onChange={setMarket} />
      <section aria-label={t.itemDistricts.title} className="mx-3 mb-10 text-ink-strong">
        <p className="mb-2.5 px-1 text-13 text-ink">{basis}</p>
        <div className={cx("mb-3 grid gap-2", seoul && selectedRow && "grid-cols-2")}>
          {seoul && <Summary row={seoul} market={market} href={href(seoul)} />}
          {selectedRow && <Summary row={selectedRow} market={market} href={href(selectedRow)} active />}
        </div>
        <div className="rounded-popover border border-line bg-white px-2.5 py-1">
          <table className="w-full table-fixed border-collapse text-left text-14 tabular-nums [&_.text-up]:text-[color-mix(in_srgb,var(--color-up)_85%,var(--color-ink-strong))] [&_.text-muted]:text-ink" style={{ "--label-space": labelSpace } as CSSProperties}>
            <caption className="sr-only">{t.itemDistricts.title} · {t.itemDistricts.sortNote}</caption>
            <colgroup><col className="w-[24%]" /><col className="w-[51%]" /><col className="w-[25%]" /></colgroup>
            <thead className="border-b border-line text-13 leading-tight">
              <tr>
                <th scope="col" className="py-2.5 pr-1">{t.itemDistricts.district}</th>
                <th scope="col" className="py-2.5">{t.itemDistricts.average}<span className="mt-0.5 block text-11 font-normal text-ink">{t.itemDistricts.sortNote}</span></th>
                <th scope="col" className="py-2.5 text-right">{t.itemDistricts.change}<span className="mt-0.5 block text-11 font-normal text-ink">{t.home.sinceLast(WINDOW_WEEKS)}</span></th>
              </tr>
            </thead>
            <tbody>
              {districts.map((row) => {
                const stat = row.stats[market];
                const selected = row === selectedRow;
                return (
                  <tr key={row.slug} className={cx("relative h-11 border-b border-divider focus-within:outline-2 focus-within:-outline-offset-2 hover:bg-surface",
                    selected && "bg-surface")}>
                    <th scope="row" className="py-1.5 pr-1 text-left font-semibold leading-tight [overflow-wrap:anywhere]">
                      <Link href={href(row)} prefetch={false} aria-current={selected ? "true" : undefined} className="after:absolute after:inset-0 after:z-10 focus-visible:outline-none">
                        {row.name}{(row.slug === home || selected) && <small className="mt-0.5 block text-11 font-medium text-ink">{row.slug === home ? t.common.myDistrict : t.itemDistricts.viewing}</small>}
                      </Link>
                    </th>
                    <td className="py-1.5">
                      {stat.price === null ? <span className="text-13 text-ink">{t.common.noSurvey}</span> : (
                        <div className="relative mr-(--label-space) h-6 border-l border-chart-grid">
                          <div className="relative top-1/2 h-3 -translate-y-1/2 rounded-r-sm bg-chart-line"
                            style={{ width: `${axis ? 100 * stat.price / axis.max : 0}%` }}>
                            <span className="absolute top-1/2 left-full -translate-y-1/2 pl-1 text-13 font-semibold whitespace-nowrap">{formatPrice(stat.price, lang)}</span>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 text-right text-13">{stat.price === null ? <span aria-label={t.common.noCompare}>—</span> : <Change stat={stat} compact />}</td>
                  </tr>
                );
              })}
            </tbody>
            {/* The axis keeps the table's font size: --label-space is in ch/em, so a smaller font here would shift its end. */}
            {axis && <tfoot aria-hidden="true"><tr><td /><td className="pt-1.5 pb-5">
              <div className="relative mr-(--label-space) border-t border-chart-grid text-ink">
                {axis.ticks.map((tick) => <span key={tick} className={cx("absolute top-0 pt-1 text-11 whitespace-nowrap before:absolute before:top-0 before:h-1 before:border-l before:border-chart-grid",
                  tick === 0 ? "before:left-0" : tick === axis.max ? "-translate-x-full before:right-0" : "hidden -translate-x-1/2 before:left-1/2 min-[460px]:block")}
                  style={{ left: `${100 * tick / axis.max}%` }}>{formatWon(tick, lang)}</span>)}
              </div>
            </td><td /></tr></tfoot>}
          </table>
        </div>
      </section>
    </>
  );
}
