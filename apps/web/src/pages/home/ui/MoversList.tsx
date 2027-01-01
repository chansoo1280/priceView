import Link from "next/link";
import type { Mover } from "@/entities/price";
import { getDictionary, localePath, type Lang } from "@/shared/i18n";
import { formatPrice } from "@/shared/lib/format";

/** 지금 싼 / 지금 비싼 품목 3개 each, by % vs the usual price (feature-proposals 3-5). */
export function MoversList({ gu, lang, title, movers }: { gu: string; lang: Lang; title: string; movers: Mover[] }) {
  if (movers.length === 0) return null;
  const t = getDictionary(lang);
  return (
    <section className="rounded-card px-4.5 py-3.5 shadow-raised">
      <h2 className="mb-1.5 text-16 font-bold">{title}</h2>
      <ol className="divide-y divide-divider">
        {movers.map((m) => {
          const pct = m.stat.usualPct!;
          return (
            <li key={m.itemId}>
              <Link
                href={localePath(lang, `/${gu}/${m.groupSlug}#item-${m.itemId}`)}
                prefetch={false}
                className={`grid min-h-11 items-center gap-2.5 py-1.75 text-15 max-[359px]:gap-1.5 ${lang === "ko" ? "grid-cols-[minmax(0,1fr)_auto_76px]" : "grid-cols-[minmax(0,1fr)_auto_auto]"}`}
              >
                <span className="min-w-0 wrap-anywhere">{m.name}</span>
                <span className="font-semibold">{formatPrice(m.stat.price!, lang)}</span>
                <span className={`text-right font-semibold whitespace-nowrap ${pct < 0 ? "text-down" : "text-up"}`}>
                  {t.price.moverPct(Math.abs(pct), pct < 0)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
