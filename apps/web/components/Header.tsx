import type { ReactNode } from "react";
import s from "./Header.module.scss";

/** Sub-page header: left button, centred title, right buttons (legacy Organisms/Header). */
export function Header({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <header className={s.header}>
      <div className={s.side}>{left}</div>
      <h1 className={s.title}>{title}</h1>
      <div className={`${s.side} ${s.right}`}>{right}</div>
    </header>
  );
}
