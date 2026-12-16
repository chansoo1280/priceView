"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "@/shared/lib/cx";

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  /** 자식 요소 */
  children: ReactNode;
  /** 변형: default | elevated | outlined */
  variant?: "default" | "elevated" | "outlined";
  /** 패딩: none | sm | md | lg */
  padding?: "none" | "sm" | "md" | "lg";
  /** 인터랙티브 요소 여부 (호버 효과 등) */
  interactive?: boolean;
  /** HTML 태그 (기본: div, article 등으로 변경 가능) */
  as?: "div" | "article" | "section";
};

/**
 * 카드 프리미티브
 * - variant: default(기본), elevated(그림자 강조), outlined(테두리)
 * - padding: none, sm, md(기본), lg
 * - interactive: 호버/포커스 효과 적용
 * - as: 렌더링할 HTML 태그 (기본: div)
 */
export function Card({ children, variant = "default", padding = "md", interactive = false, as: Component = "div", className, ...props }: CardProps) {
  const variantStyles = {
    default: "bg-white shadow-card",
    elevated: "bg-white shadow-elevated",
    outlined: "bg-white border border-line shadow-none",
  };
  const paddingStyles = {
    none: "",
    sm: "p-3",
    md: "p-5",
    lg: "p-7",
  };
  const interactiveStyles = interactive
    ? "transition-shadow hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-active"
    : "";

  return (
    <Component
      className={cx("rounded-card", variantStyles[variant], paddingStyles[padding], interactiveStyles, className)}
      {...props}
    >
      {children}
    </Component>
  );
}