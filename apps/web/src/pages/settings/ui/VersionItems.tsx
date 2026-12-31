"use client";

import { useUpdates } from "@/features/app-update";
import { useI18n } from "@/shared/i18n";
import { settingList as s } from "./settingList";

/** These rows are optional: version checks require the native app, reviews a configured store URL. */
export function VersionItems({ reviewUrl }: { reviewUrl?: string }) {
  const updates = useUpdates();
  const { t: dict } = useI18n();
  const t = dict.settings;
  const storeReview = updates?.platform === "ios" ? undefined : reviewUrl;
  if (!updates && !storeReview) return null;
  return (
    <section className={s.section}>
      <h2 className={s.heading}>{t.appInfo}</h2>
      <ul className={s.list}>
        {updates && <>
          <li className={s.item}>{t.currentVersion}<span className={s.value}>{updates.current || t.unknown}</span></li>
          {updates.check && <>
          <li className={s.item}>{t.latestVersion}<span className={s.value}>{updates.latest || t.unknown}</span></li>
          <li>
            <button type="button" className={s.item + " w-full"} onClick={updates.check}>
              {t.checkUpdate}<span aria-hidden="true">›</span>
            </button>
            {updates.message && <p role="status" className="px-4 pb-3 text-14 text-muted">{updates.message}</p>}
          </li>
          </>}
        </>}
        {storeReview && <li>
          <a href={storeReview} className={s.item} target="_blank" rel="noreferrer">
            {t.review}<span className={s.value} aria-hidden="true">›</span>
          </a>
        </li>}
      </ul>
    </section>
  );
}
