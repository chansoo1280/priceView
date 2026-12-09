"use client";
import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DISTRICTS, districtBySlug } from "@/lib/districts";
import { useLocateDistrict } from "@/lib/location";
import { KEYS, writeStored } from "@/lib/storage";
import { IconButton } from "./IconButton";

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
  const [isPending, startTransition] = useTransition();
  const [confirmMsg, setConfirmMsg] = useState<string | null>(null);
  const clearMessageRef = useRef<() => void>(() => {});

  const go = useCallback(
    (slug: string) => {
      clearMessageRef.current();
      if (saveAsHome) writeStored(KEYS.district, slug);
      if (slug === current) {
        const d = districtBySlug(current);
        setConfirmMsg(`지금 보고 있는 ${d?.name ?? current}구가 내 위치예요.`);
        setTimeout(() => setConfirmMsg(null), 3000);
        return;
      }
      setConfirmMsg(null);
      startTransition(() => {
        router.push(`/${slug}${suffix}`);
      });
    },
    [current, suffix, saveAsHome, router, startTransition],
  );

  const { busy, message, locate, clearMessage } = useLocateDistrict(go);
  clearMessageRef.current = clearMessage;

  const statusMessage = busy ? "내 위치를 찾는 중이에요…" : confirmMsg ?? message ?? null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label className="relative after:pointer-events-none after:absolute after:top-1/2 after:right-3.5 after:size-1.75 after:-translate-y-[70%] after:rotate-45 after:border-r-2 after:border-b-2 after:border-chevron after:content-['']">
          <span className="sr-only">동네 선택</span>
          <select
            className="h-9 appearance-none rounded-full border border-line bg-white pr-8.5 pl-3.5 text-16 text-ink shadow-control"
            value={current}
            onChange={(e) => go(e.target.value)}
          >
            {DISTRICTS.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <IconButton
          icon="/icons/location.svg"
          label={busy ? "위치 찾는 중" : "내 위치로 동네 찾기"}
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
