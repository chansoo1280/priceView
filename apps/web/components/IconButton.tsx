import Link from "next/link";
import type { MouseEventHandler } from "react";
import { cx } from "@/lib/cx";

type Props = {
  icon: string;
  label: string;
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** White round button with a shadow (legacy Button type="default"). */
  filled?: boolean;
  pressed?: boolean;
};

/** 36px icon-only button or link (legacy Atom/Button). */
export function IconButton({ icon, label, href, onClick, filled, pressed }: Props) {
  const className = cx(
    "inline-flex size-9 flex-none items-center justify-center p-0",
    filled ? "rounded-full border border-line bg-white shadow-control" : "bg-transparent",
  );
  const img = <img src={icon} alt="" width={24} height={24} />;
  if (href) {
    return (
      <Link href={href} className={className} aria-label={label}>
        {img}
      </Link>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick} aria-label={label} aria-pressed={pressed}>
      {img}
    </button>
  );
}
