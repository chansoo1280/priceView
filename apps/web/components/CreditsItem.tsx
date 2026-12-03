"use client";
import { useRef } from "react";
import list from "./SettingList.module.scss";
import s from "./CreditsItem.module.scss";

const PEOPLE = [
  { role: "개발", name: "김찬수" },
  { role: "디자인", name: "박진구" },
];

/** "도움을 주신 사람들" row that opens a small popup (legacy AlertModal, now a native <dialog>). */
export function CreditsItem() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <li>
      <button type="button" className={`${list.item} ${s.row}`} onClick={() => dialog.current?.showModal()}>
        도움을 주신 사람들 <span className={list.value}>›</span>
      </button>
      <dialog
        ref={dialog}
        className={s.dialog}
        aria-labelledby="credits-title"
        onClick={(e) => {
          // Tap outside the box closes it.
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className={s.box}>
          <h2 id="credits-title" className={s.title}>
            도움을 주신 사람들
          </h2>
          <dl className={s.people}>
            {PEOPLE.map((p) => (
              <div key={p.role} className={s.person}>
                <dt>{p.role}</dt>
                <dd>{p.name}</dd>
              </div>
            ))}
          </dl>
          <form method="dialog">
            <button type="submit" className={s.close}>
              확인
            </button>
          </form>
        </div>
      </dialog>
    </li>
  );
}
