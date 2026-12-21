"use client";

import type { HTMLAttributes } from "react";
import { useI18n } from "@/shared/i18n";
import { cx } from "@/shared/lib/cx";

export type SpinnerProps = HTMLAttributes<HTMLSpanElement> & {
  /** 크기: sm | md(기본) | lg */
  size?: "sm" | "md" | "lg";
  /** 색상: primary(기본) | white | muted */
  color?: "primary" | "white" | "muted";
  /** 접근성 라벨 */
  label?: string;
};

/**
 * 로딩 스피너 프리미티브
 * - size: sm(16px), md(24px, 기본), lg(32px)
 * - color: primary(기본), white, muted
 */
export function Spinner({ size = "md", color = "primary", label, className, ...props }: SpinnerProps) {
  const { t } = useI18n();
  const sizeStyles = {
    sm: "size-4",
    md: "size-6",
    lg: "size-8",
  };
  const colorStyles = {
    primary: "text-active",
    white: "text-white",
    muted: "text-muted",
  };

  return (
    <span
      role="status"
      aria-label={label ?? t.common.loading}
      className={cx("inline-block animate-spin rounded-full border-2 border-current border-t-transparent", sizeStyles[size], colorStyles[color], className)}
      {...props}
    />
  );
}