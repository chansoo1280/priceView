"use client";

import type { ButtonHTMLAttributes, ForwardedRef, ReactNode } from "react";
import { forwardRef } from "react";
import { cx } from "@/shared/lib/cx";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** 자식 요소 */
  children: ReactNode;
  /** 변형: primary | secondary | outline | ghost */
  variant?: "primary" | "secondary" | "outline" | "ghost";
  /** 크기: sm | md | lg */
  size?: "sm" | "md" | "lg";
  /** 전체 너비 사용 */
  fullWidth?: boolean;
  /** 로딩 상태 */
  loading?: boolean;
};

/**
 * 기본 버튼 프리미티브
 * - variant: primary(기본), secondary, outline, ghost
 * - size: sm, md(기본), lg
 * - fullWidth: 전체 너비 사용
 * - loading: 로딩 상태 시 스피너 표시 및 비활성화
 */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ children, variant = "primary", size = "md", fullWidth = false, loading = false, disabled, className, ...props }, ref) => {
    const baseStyles = "inline-flex items-center justify-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none";
    const variantStyles = {
      primary: "bg-active text-on-active hover:bg-active/90 focus-visible:ring-active",
      secondary: "bg-surface text-ink hover:bg-surface/80 border border-line focus-visible:ring-line",
      outline: "bg-transparent border border-line text-ink hover:bg-line focus-visible:ring-line",
      ghost: "bg-transparent text-ink hover:bg-line focus-visible:ring-line",
    };
    const sizeStyles = {
      sm: "h-8 px-3 text-13 rounded-field",
      md: "h-10 px-4 text-15 rounded-field",
      lg: "h-12 px-6 text-17 rounded-field",
    };

    return (
      <button
        ref={ref}
        className={cx(baseStyles, variantStyles[variant], sizeStyles[size], fullWidth && "w-full", className)}
        disabled={disabled || loading}
        {...props}
      >
        {loading && <span className="spinner mr-2" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";

export { Button };