"use client";

import { useUpdates } from "@/features/app-update";
import { settingList as s } from "./settingList";

export function VersionItems() {
  const updates = useUpdates();
  if (!updates) return null;
  return <>
    <li className={s.item}>현재 앱 버전<span className={s.value}>{updates.current || "확인 불가"}</span></li>
    <li className={s.item}>최신 앱 버전<span className={s.value}>{updates.latest || "확인 불가"}</span></li>
    <li>
      <button className={s.item + " w-full"} onClick={updates.check}>업데이트 확인<span aria-hidden>›</span></button>
      {updates.message && <p role="status" className="px-4 pb-3 text-14 text-muted">{updates.message}</p>}
    </li>
  </>;
}
