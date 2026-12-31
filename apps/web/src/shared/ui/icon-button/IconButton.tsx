"use client";

import Link from "next/link";
import type { MouseEventHandler } from "react";
import { cx } from "@/shared/lib/cx";

export type Props = {
  icon: string;
  label: string;
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** White round button with a shadow (legacy Button type="default"). */
  filled?: boolean;
  pressed?: boolean;
  /** 로딩 중 시각적 표시: 아이콘 대신 스피너를 보여 주고 버튼을 비활성화한다. */
  busy?: boolean;
  /** 버튼을 비활성화한다. */
  disabled?: boolean;
};

/** 44px icon-only button or link (legacy Atom/Button). */
export function IconButton({ icon, label, href, onClick, filled, pressed, busy, disabled }: Props) {
  const className = cx(
    "inline-flex size-11 flex-none items-center justify-center p-0",
    disabled ? "opacity-50 pointer-events-none" : "",
    filled ? "rounded-full border border-line bg-white shadow-control" : "bg-transparent",
  );
  const content = busy ? (
    <span className="spinner" aria-hidden="true" />
  ) : (
    <img src={icon} alt="" width={24} height={24} />
  );
  if (href) {
    return (
      <Link href={href} className={className} aria-label={label} aria-busy={busy}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      aria-busy={busy}
    >
      {content}
    </button>
  );
}