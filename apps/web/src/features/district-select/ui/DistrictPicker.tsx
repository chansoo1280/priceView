"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DISTRICTS, districtBySlug } from "@priceview/shared/districts";
import { useI18n } from "@/shared/i18n";
import { useLocateDistrict } from "../model/location";
import { districtLabel } from "../model/districtLabel";
import { KEYS, writeStored } from "@/shared/lib/storage";
import { IconButton } from "@/shared/ui/icon-button";

type Props = {
  current: string;
  /** Path after the district segment, e.g. "/apple". The picker navigates to `/${slug}${suffix}`. */
  suffix: string;
  /** Home: the choice becomes 우리 동네. Item screens: just look at another district. */
  saveAsHome?: boolean;
};

/** District select + 내 위치 button (legacy Select + location button). `suffix` and `current` are Korean paths; the language prefix is added here. */
export function DistrictPicker({ current, suffix, saveAsHome }: Props) {
  const router = useRouter();
  const { lang, t, path } = useI18n();
  const [confirmMsg, setConfirmMsg] = useState<string | null>(null);
  const clearMessageRef = useRef<() => void>(() => {});

  const go = useCallback(
    (slug: string) => {
      clearMessageRef.current();
      if (saveAsHome) writeStored(KEYS.district, slug);
      if (slug === current) {
        const d = districtBySlug(current);
        setConfirmMsg(t.district.alreadyHere(d ? districtLabel(d, lang) : current));
        setTimeout(() => setConfirmMsg(null), 3000);
        return;
      }
      setConfirmMsg(null);
      router.push(path(`/${slug}${suffix}`));
    },
    [current, suffix, saveAsHome, router, lang, t, path],
  );

  const { busy, message, locate, clearMessage } = useLocateDistrict(go);
  clearMessageRef.current = clearMessage;

  const statusMessage = busy ? t.district.locatingStatus : confirmMsg ?? message ?? null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label className="relative after:pointer-events-none after:absolute after:top-1/2 after:right-3.5 after:size-1.75 after:-translate-y-[70%] after:rotate-45 after:border-r-2 after:border-b-2 after:border-chevron after:content-['']">
          <span className="sr-only">{t.district.select}</span>
          <select
            className="h-9 appearance-none rounded-full border border-line bg-white pr-8.5 pl-3.5 text-16 text-ink shadow-control"
            value={current}
            onChange={(e) => go(e.target.value)}
          >
            {DISTRICTS.map((d) => (
              <option key={d.slug} value={d.slug}>
                {districtLabel(d, lang)}
              </option>
            ))}
          </select>
        </label>
        <IconButton
          icon="/icons/location.svg"
          label={busy ? t.district.locatingShort : t.district.locateButton}
          onClick={locate}
          filled
          busy={busy}
          disabled={busy}
        />
      </div>
      {statusMessage && (
        <p className="text-13 text-muted" role="status">{statusMessage}</p>
      )}
    </div>
  );
}
