"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/shared/i18n";
import { isNativeApp, nativePlatform } from "@/shared/lib/native";
import { settingList as s } from "./settingList";

const SPONSOR_URL = "https://github.com/sponsors/chansoo1280";

/** No server-rendered link: iOS and unrecognized native platforms must never display it,
 * including before hydration. Android uses the existing gesture-checked external navigation;
 * browsers open a separate tab with no opener or referrer. No in-app purchase or reward. */
export function SponsorItem() {
  const { t: { settings: t } } = useI18n();
  const [platform, setPlatform] = useState<"web" | "android" | null>(null);
  useEffect(() => {
    if (!isNativeApp()) setPlatform("web");
    else if (nativePlatform() === "android") setPlatform("android");
  }, []);
  if (!platform) return null;
  return (
    <section className={s.section} aria-label={t.sponsor}>
      <ul className={s.list}>
        <li>
          <a href={SPONSOR_URL} className={s.item + " focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-active"} target={platform === "web" ? "_blank" : "_self"}
            rel="noopener noreferrer" aria-describedby="sponsor-note">
            {t.sponsor}<span className={s.value}>GitHub Sponsors ›</span>
          </a>
        </li>
      </ul>
      <p id="sponsor-note" className="mx-1.5 mt-2 text-13 text-muted">{t.sponsorNote}</p>
    </section>
  );
}
