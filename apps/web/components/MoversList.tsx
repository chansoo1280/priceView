import Link from "next/link";
import { formatWon } from "@/lib/format";
import type { Mover } from "@/lib/queries";
import s from "./MoversList.module.scss";

/** 지금 싼 / 지금 비싼 품목 3개 each, by % vs the usual price (feature-proposals 3-5). */
export function MoversList({ gu, title, movers }: { gu: string; title: string; movers: Mover[] }) {
  if (movers.length === 0) return null;
  return (
    <section className={s.box}>
      <h2 className={s.title}>{title}</h2>
      <ol className={s.list}>
        {movers.map((m) => {
          const pct = m.stat.usualPct!;
          return (
            <li key={m.itemId}>
              <Link href={`/${gu}/${m.groupSlug}`} className={s.row}>
                <span className={s.name}>{m.name}</span>
                <span className={s.price}>{formatWon(m.stat.price!)}원</span>
                <span className={pct < 0 ? s.cheap : s.pricey}>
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
