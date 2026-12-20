"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DISTRICTS } from "@priceview/shared/districts";
import { IntroCards, introPrimaryButton } from "@/features/app-intro";
import { DistrictChooser } from "@/features/district-select";
import { KEYS, readStored, writeStored } from "@/shared/lib/storage";

/** Where 건너뛰기 lands and what the 동네 select starts at (spec 006 FR-03). */
const DEFAULT_DISTRICT = "seoul";

/**
 * `/`: with a saved 우리 동네, go straight to its home. Otherwise this is the first run: three
 * intro cards. The last one finds 우리 동네 by location (moves at once) or marks it in a select,
 * 서울 전체 until changed, for its 시작 button (spec 006).
 */
export function StartPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState(DEFAULT_DISTRICT);

  useEffect(() => {
    const saved = readStored(KEYS.district);
    if (saved && DISTRICTS.some((d) => d.slug === saved)) router.replace(`/${saved}`);
    else setReady(true);
  }, [router]);

  const choose = (slug: string) => {
    writeStored(KEYS.district, slug);
    router.push(`/${slug}`);
  };

  if (!ready) return <main className="min-h-dvh" aria-busy="true" />;

  return (
    <IntroCards
      onSkip={() => choose(DEFAULT_DISTRICT)}
      lastAction={
        <button type="button" className={introPrimaryButton} onClick={() => choose(picked)}>
          시작
        </button>
      }
      lastExtra={<DistrictChooser value={picked} onChange={setPicked} onLocate={choose} />}
    />
  );
}
