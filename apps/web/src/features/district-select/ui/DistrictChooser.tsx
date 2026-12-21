"use client";
import { DISTRICTS } from "@priceview/shared/districts";
import { useI18n } from "@/shared/i18n";
import { useLocateDistrict } from "../model/location";
import { districtLabel } from "../model/districtLabel";

type Props = {
  /** The district picked in the select (moving happens on the card's 시작 button). */
  value: string;
  onChange: (slug: string) => void;
  /** Called with the district found by "내 위치로 찾기", which moves right away. */
  onLocate: (slug: string) => void;
};

/**
 * Big "내 위치로 찾기" button + "직접 고르기" select on the last intro card, on first run and
 * from 설정 (spec 006 FR-05). The select only marks a district so a slip on the option list
 * doesn't navigate; the card's 시작 button moves (2026-12-20).
 */
export function DistrictChooser({ value, onChange, onLocate }: Props) {
  const { lang, t } = useI18n();
  const { busy, message, locate } = useLocateDistrict(onLocate);
  return (
    <div className="mt-2 flex w-full flex-col items-center gap-2">
      <button
        type="button"
        className="inline-flex h-12 items-center gap-2 rounded-full bg-active px-6 text-17 font-semibold text-on-active disabled:opacity-60"
        onClick={locate}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? (
          <span className="spinner" aria-hidden="true" />
        ) : (
          <img src="/icons/location.svg" alt="" width={20} height={20} className="size-5 brightness-0 invert" />
        )}
        {busy ? t.district.locating : t.district.locate}
      </button>
      <p className="min-h-5 text-14 text-muted" role="status">
        {busy ? t.district.locatingStatus : message ?? ""}
      </p>
      <label className="flex flex-col items-center gap-1.5">
        <span className="text-14 text-muted">{t.district.orPick}</span>
        <span className="relative after:pointer-events-none after:absolute after:top-1/2 after:right-3.5 after:size-1.75 after:-translate-y-[70%] after:rotate-45 after:border-r-2 after:border-b-2 after:border-chevron after:content-['']">
          <select
            aria-label={t.district.pick}
            className="h-10 appearance-none rounded-full border border-line bg-white pr-8.5 pl-4 text-16 text-ink shadow-control"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          >
            {DISTRICTS.map((d) => (
              <option key={d.slug} value={d.slug}>
                {districtLabel(d, lang)}
              </option>
            ))}
          </select>
        </span>
      </label>
      <p className="text-13 text-muted">{t.district.changeLater}</p>
    </div>
  );
}
