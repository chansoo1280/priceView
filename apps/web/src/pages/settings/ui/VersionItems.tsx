"use client";

import { useUpdates } from "@/features/app-update";
import { useI18n } from "@/shared/i18n";
import { settingList as s } from "./settingList";

export function VersionItems() {
  const updates = useUpdates();
  const { t: dict } = useI18n();
  const t = dict.settings;
  if (!updates) return null;
  return <>
    <li className={s.item}>{t.currentVersion}<span className={s.value}>{updates.current || t.unknown}</span></li>
    <li className={s.item}>{t.latestVersion}<span className={s.value}>{updates.latest || t.unknown}</span></li>
    <li>
      <button className={s.item + " w-full"} onClick={updates.check}>{t.checkUpdate}<span aria-hidden>›</span></button>
      {updates.message && <p role="status" className="px-4 pb-3 text-14 text-muted">{updates.message}</p>}
    </li>
  </>;
}
