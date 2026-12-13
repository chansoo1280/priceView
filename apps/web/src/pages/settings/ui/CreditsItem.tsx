"use client";
import { useRef } from "react";
import { settingList as list } from "./settingList";

const PEOPLE = [
  { role: "개발", name: "김찬수" },
  { role: "디자인", name: "박진구" },
];

/** "도움을 주신 사람들" row that opens a small popup (legacy AlertModal, now a native <dialog>). */
export function CreditsItem() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <li>
      <button type="button" className={`${list.item} w-full bg-transparent text-left`} onClick={() => dialog.current?.showModal()}>
        도움을 주신 사람들 <span className={list.value}>›</span>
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
            도움을 주신 사람들
          </h2>
          <dl className="grid gap-2">
            {PEOPLE.map((p) => (
              <div key={p.role} className="flex justify-between text-16 [&>dd]:font-semibold [&>dt]:text-muted">
                <dt>{p.role}</dt>
                <dd>{p.name}</dd>
              </div>
            ))}
          </dl>
          <form method="dialog">
            <button type="submit" className="h-11 w-full rounded-full bg-active text-16 font-semibold text-on-active">
              확인
            </button>
          </form>
        </div>
      </dialog>
    </li>
  );
}
