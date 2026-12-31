"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DISTRICTS } from "@priceview/shared/districts";
import { IntroCards, introPrimaryButton } from "@/features/app-intro";
import { DistrictChooser } from "@/features/district-select";
import { LanguageSelect } from "@/features/language-select";
import { useI18n } from "@/shared/i18n";
import { KEYS, readStored, writeStored } from "@/shared/lib/storage";

/**
 * `/settings/intro`: the intro cards again, from 설정 > 사용자 가이드 (spec 006 FR-06).
 * The last card picks 우리 동네 like the first run (select starts at the saved one; 시작 saves it
 * and opens that home). 건너뛰기 returns to 설정 without changing it. The language select is here
 * too (spec 007 FR-03).
 */
export function AppIntroPage() {
  const router = useRouter();
  const { t, path } = useI18n();
  const [picked, setPicked] = useState("seoul");
  // Start the select at the saved 우리 동네 once in the browser (the page is static).
  useEffect(() => {
    const saved = readStored(KEYS.district);
    if (saved && DISTRICTS.some((d) => d.slug === saved)) setPicked(saved);
  }, []);
  const close = () => {
    if (window.history.length > 1) router.back();
    else router.replace(path("/settings"));
  };
  const choose = (slug: string) => {
    writeStored(KEYS.district, slug);
    router.push(path(`/${slug}`));
  };
  return (
    <IntroCards
      onSkip={close}
      topBarClassName="mt-3"
      topLeft={(rememberCard) => (
        <LanguageSelect variant="compact" onBeforeSwitch={rememberCard} className="[&>select]:border-0 [&>select]:bg-transparent [&>select]:text-ink-strong [&>select]:shadow-none [&>select:focus-visible]:outline-2 [&>select:focus-visible]:outline-active [&>img]:brightness-0 after:border-ink-strong!" />
      )}
      lastAction={
        <button type="button" className={introPrimaryButton} onClick={() => choose(picked)}>
          {t.intro.start}
        </button>
      }
      lastExtra={<DistrictChooser value={picked} onChange={setPicked} onLocate={choose} />}
    />
  );
}
