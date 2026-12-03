import type { ReactNode } from "react";

/** Sub-page header: left button, centred title, right buttons (legacy Organisms/Header). */
export function Header({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    // The header colour fills the status bar area (android-e2e-plan 1-3).
    <header className="sticky top-0 z-10 mb-4 flex h-[calc(60px+var(--sat))] items-center justify-between bg-surface px-2.5 pt-(--sat) shadow-bar">
      <div className="flex min-w-9 items-center gap-1">{left}</div>
      <h1 className="absolute left-1/2 max-w-[calc(100%-120px)] -translate-x-1/2 truncate text-20 font-bold text-ink-strong">
        {title}
      </h1>
      <div className="flex min-w-9 items-center justify-end gap-1">{right}</div>
    </header>
  );
}
