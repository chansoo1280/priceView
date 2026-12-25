"use client";
import { useRef } from "react";
import { useI18n } from "@/shared/i18n";
import { SettingsIcon } from "./SettingsIcon";
import { settingList as list } from "./settingList";

/** Names as each person writes them (spec 007 FR-10); only the roles are translated. */
const PEOPLE = [
  { role: "dev", name: "김찬수" },
  { role: "design", name: "박진구" },
] as const;

/** "도움을 주신 사람들" row that opens a small popup (legacy AlertModal, now a native <dialog>). */
export function CreditsItem() {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t: dict } = useI18n();
  const t = dict.settings;
  return (
    <li>
      <button type="button" className={list.tile} onClick={() => dialog.current?.showModal()}>
        <SettingsIcon name="credits" />{t.credits}
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[min(320px,calc(100vw-48px))] rounded-card bg-surface p-0 text-ink shadow-dialog backdrop:bg-black/40"
        aria-labelledby="credits-title"
        onClick={(e) => {
          // Tap outside the box closes it.
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="flex flex-col gap-4 px-5.5 pt-6 pb-5">
          <h2 id="credits-title" className="text-center text-18 font-bold text-ink-strong">
            {t.credits}
          </h2>
          <dl className="grid gap-2">
            {PEOPLE.map((p) => (
              <div key={p.role} className="flex justify-between text-16 [&>dd]:font-semibold [&>dt]:text-muted">
                <dt>{t.creditRoles[p.role]}</dt>
                <dd>{p.name}</dd>
              </div>
            ))}
          </dl>
          <form method="dialog">
            <button type="submit" className="h-11 w-full rounded-full bg-active text-16 font-semibold text-on-active">
              {dict.common.ok}
            </button>
          </form>
        </div>
      </dialog>
    </li>
  );
}
