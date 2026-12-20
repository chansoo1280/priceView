"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DISTRICTS } from "@priceview/shared/districts";
import { IntroCards, introPrimaryButton } from "@/features/app-intro";
import { useLocateDistrict } from "@/features/district-select";
import { KEYS, readStored, writeStored } from "@/shared/lib/storage";

/** Where 건너뛰기 and "서울 전체로 시작" land (spec 006 FR-03). */
const DEFAULT_DISTRICT = "seoul";

/**
 * `/`: with a saved 우리 동네, go straight to its home. Otherwise this is the first run: three
 * intro cards, the last of which picks 우리 동네 by location or from a select (spec 006).
 */
export function StartPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = readStored(KEYS.district);
    if (saved && DISTRICTS.some((d) => d.slug === saved)) router.replace(`/${saved}`);
    else setReady(true);
  }, [router]);

  const choose = (slug: string) => {
    writeStored(KEYS.district, slug);
    router.push(`/${slug}`);
  };

  const { busy, message, locate } = useLocateDistrict(choose);

  if (!ready) return <main className="min-h-dvh" aria-busy="true" />;

  return (
    <IntroCards
      onSkip={() => choose(DEFAULT_DISTRICT)}
      lastAction={
        <button type="button" className={introPrimaryButton} onClick={() => choose(DEFAULT_DISTRICT)}>
          서울 전체로 시작
        </button>
      }
      lastExtra={
        <div className="mt-2 flex w-full flex-col items-center gap-2">
          <button
            type="button"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-active px-6 text-17 font-semibold text-on-active disabled:opacity-60"
            onClick={locate}
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : <img src="/icons/location.svg" alt="" width={20} height={20} className="size-5 brightness-0 invert" />}
            {busy ? "위치 찾는 중…" : "내 위치로 찾기"}
          </button>
          <p className="min-h-5 text-14 text-muted" role="status">
            {busy ? "내 위치를 찾는 중이에요…" : message ?? ""}
          </p>
          <label className="relative after:pointer-events-none after:absolute after:top-1/2 after:right-3.5 after:size-1.75 after:-translate-y-[70%] after:rotate-45 after:border-r-2 after:border-b-2 after:border-chevron after:content-['']">
            <span className="sr-only">직접 고르기</span>
            <select
              className="h-10 appearance-none rounded-full border border-line bg-white pr-8.5 pl-4 text-16 text-ink shadow-control"
              value=""
              onChange={(e) => e.target.value && choose(e.target.value)}
            >
              <option value="" disabled>
                직접 고르기
              </option>
              {DISTRICTS.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-13 text-muted">고른 동네는 홈에서 언제든 바꿀 수 있어요.</p>
        </div>
      }
    />
  );
}
