import Link from "next/link";
import { formatWon } from "@/shared/lib/format";
import type { Mover } from "@/entities/price";

/** 지금 싼 / 지금 비싼 품목 3개 each, by % vs the usual price (feature-proposals 3-5). */
export function MoversList({ gu, title, movers }: { gu: string; title: string; movers: Mover[] }) {
  if (movers.length === 0) return null;
  return (
    <section className="rounded-card px-4.5 py-3.5 shadow-raised">
      <h2 className="mb-1.5 text-16 font-bold">{title}</h2>
      <ol className="divide-y divide-divider">
        {movers.map((m) => {
          const pct = m.stat.usualPct!;
          return (
            <li key={m.itemId}>
              <Link
                href={`/${gu}/${m.groupSlug}`}
                className="grid grid-cols-[1fr_auto_76px] items-center gap-2.5 py-1.75 text-15"
              >
                <span className="truncate">{m.name}</span>
                <span className="font-semibold">{formatWon(m.stat.price!)}원</span>
                <span className={`text-right font-semibold whitespace-nowrap ${pct < 0 ? "text-down" : "text-up"}`}>
                  {Math.abs(pct)}% {pct < 0 ? "저렴" : "비쌈"}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
