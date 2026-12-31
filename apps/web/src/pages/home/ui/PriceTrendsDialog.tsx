"use client";

import { useId, useRef, type ReactNode } from "react";
import { useI18n } from "@/shared/i18n";

/** The server-rendered mover rows are retained; only the presentation moves into the dialog. */
export function PriceTrendsDialog({ children, empty }: { children: ReactNode; empty: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const navigating = useRef(false);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="home-trends-trigger"
        aria-label={t.home.trends}
        title={t.home.trends}
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => {
          navigating.current = false;
          dialog.current?.showModal();
          close.current?.focus({ preventScroll: true });
        }}
      >
        <img src="/icons/chart.svg" alt="" width={24} height={24} />
      </button>
      <dialog
        ref={dialog}
        id={id}
        data-home-trends-dialog
        aria-labelledby={`${id}-title`}
        className="home-trends-dialog"
        onClose={() => {
          if (!navigating.current && !trigger.current?.closest("[inert]")) {
            trigger.current?.focus({ preventScroll: true });
          }
        }}
        onClick={(e) => {
          if (e.target === dialog.current) {
            dialog.current?.close();
          } else if ((e.target as Element).closest("a[href]")) {
            // Link keeps its actual Next navigation; leave the dialog before entering the group.
            navigating.current = true;
            dialog.current?.close();
          }
        }}
      >
        <div className="home-trends-dialog-content">
          <div className="flex items-center justify-between gap-3">
            <h2 id={`${id}-title`} className="text-20 font-extrabold text-ink-strong">{t.home.trends}</h2>
            <button
              ref={close}
              type="button"
              className="grid size-11 flex-none place-items-center rounded-full hover:bg-tile"
              aria-label={t.common.close}
              onClick={() => dialog.current?.close()}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {empty ? <p className="py-6 text-center text-muted">{t.home.trendsEmpty}</p> : children}
        </div>
      </dialog>
    </>
  );
}
