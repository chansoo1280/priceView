"use client";
import type { ItemDetail } from "@/entities/price";
import { MarketTypeTabs, useMarketType } from "@/features/market-type-select";
import { useI18n } from "@/shared/i18n";
import { PriceCard } from "./PriceCard";

type Props = { gu: string; items: ItemDetail[]; partialMonth: string | null; picker: React.ReactNode; basis: string };

/** Body of the group screen: market type tabs, district picker, one card per item. */
export function GroupView({ gu, items, partialMonth, picker, basis }: Props) {
  const { path } = useI18n();
  const [market, setMarket] = useMarketType();
  // Items with no price for the chosen market type go last (web-plan 1-2).
  const sorted = [...items].sort(
    (a, b) => Number(a.stats[market].price === null) - Number(b.stats[market].price === null),
  );
  return (
    <>
      <MarketTypeTabs value={market} onChange={setMarket} />
      <div className="flex flex-wrap items-start justify-between gap-2 px-5">
        {picker}
        <span className="mt-2 text-13 text-muted">{basis}</span>
      </div>
      <div className="flex flex-col gap-5 px-5 pt-5 pb-10">
        {sorted.map((item) => (
          <PriceCard
            key={item.id}
            itemId={item.id}
            name={item.name}
            stat={item.stats[market]}
            months={item.months[market]}
            seoulMonths={item.seoulMonths?.[market] ?? null}
            partialMonth={partialMonth}
            districtsHref={path(`/items/${item.id}/districts?gu=${encodeURIComponent(gu)}`)}
          />
        ))}
      </div>
    </>
  );
}
