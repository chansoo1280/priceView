"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DISTRICTS } from "@/lib/districts";
import { locateDistrict, locateMessage } from "@/lib/location";
import { KEYS, writeStored } from "@/lib/storage";
import { IconButton } from "./IconButton";
import s from "./DistrictPicker.module.scss";

type Props = {
  current: string;
  /** Path after the district segment, e.g. "/apple". The picker navigates to `/${slug}${suffix}`. */
  suffix: string;
  /** Home: the choice becomes 우리 동네. Item screens: just look at another district. */
  saveAsHome?: boolean;
};

/** District select + 내 위치 button (legacy Select + location button). */
export function DistrictPicker({ current, suffix, saveAsHome }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (slug: string) => {
    setMessage(null);
    if (saveAsHome) writeStored(KEYS.district, slug);
    if (slug !== current) router.push(`/${slug}${suffix}`);
  };

  const locate = async () => {
    setBusy(true);
    const result = await locateDistrict();
    setBusy(false);
    if (result.ok) go(result.district.slug);
    else setMessage(locateMessage(result.reason));
  };

  return (
    <div className={s.wrap}>
      <div className={s.row}>
        <label className={s.selectWrap}>
          <span className="sr-only">동네 선택</span>
          <select className={s.select} value={current} onChange={(e) => go(e.target.value)}>
            {DISTRICTS.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <IconButton icon="/icons/location.svg" label={busy ? "위치 찾는 중" : "내 위치로 동네 찾기"} onClick={locate} filled />
      </div>
      {message && (
        <p className={s.message} role="status">
          {message}
        </p>
      )}
    </div>
  );
}
