import Link from "next/link";
import { formatWon } from "@/lib/format";
import type { Mover } from "@/lib/queries";
import { Change } from "./Change";
import s from "./MoversList.module.scss";

/** 많이 내린 / 많이 오른 품목 3개 each (web-plan 1-2). */
export function MoversList({ gu, title, movers }: { gu: string; title: string; movers: Mover[] }) {
  if (movers.length === 0) return null;
  return (
    <section className={s.box}>
      <h2 className={s.title}>{title}</h2>
      <ol className={s.list}>
        {movers.map((m) => (
          <li key={m.itemId}>
            <Link href={`/${gu}/${m.groupSlug}`} className={s.row}>
              <span className={s.name}>{m.name}</span>
              <span className={s.price}>{formatWon(m.stat.price!)}원</span>
              <Change stat={m.stat} compact />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
