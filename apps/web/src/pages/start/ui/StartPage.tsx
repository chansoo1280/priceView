"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DISTRICTS } from "@priceview/shared/districts";
import { IntroCards, introPrimaryButton } from "@/features/app-intro";
import { DistrictChooser } from "@/features/district-select";
import { LanguageSelect } from "@/features/language-select";
import { isLang, langForDevice, localePath, useI18n } from "@/shared/i18n";
import { KEYS, readStored, writeStored, restoreNativeStorage } from "@/shared/lib/storage";

/** Where 건너뛰기 lands and what the 동네 select starts at (spec 006 FR-03). */
const DEFAULT_DISTRICT = "seoul";

/**
 * `/` and `/en`: with a saved 우리 동네, go straight to its home. Otherwise this is the first run:
 * three intro cards. The last one finds 우리 동네 by location (moves at once) or marks it in a
 * select, 서울 전체 until changed, for its 시작 button (spec 006).
 *
 * Language (docs/specs/007-english-support FR-02): a saved language wins (LangRedirect). On a
 * real first run (no language and no 우리 동네 saved) the Korean start page sends a non-Korean
 * device to `/en`. Finishing the intro saves the language shown.
 */
export function StartPage() {
  const router = useRouter();
  const { lang, t, path } = useI18n();
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState(DEFAULT_DISTRICT);

  useEffect(() => {
    let cancelled = false;
    void restoreNativeStorage().then(() => {
    if (cancelled) return;
    const savedLang = readStored(KEYS.lang);
    const show = isLang(savedLang) ? savedLang : lang;
    const saved = readStored(KEYS.district);
    if (saved && DISTRICTS.some((d) => d.slug === saved)) {
      router.replace(localePath(show, `/${saved}`));
      return;
    }
    if (!isLang(savedLang) && lang === "ko") {
      const device = langForDevice(navigator.language);
      if (device !== lang) {
        router.replace(localePath(device, "/"));
        return;
      }
    }
    // A different saved language is handled by LangRedirect.
    if (show === lang) setReady(true);
    });
    return () => { cancelled = true; };
  }, [router, lang]);

  const choose = (slug: string) => {
    writeStored(KEYS.district, slug);
    writeStored(KEYS.lang, lang);
    router.push(path(`/${slug}`));
  };

  if (!ready) return <main className="min-h-dvh" aria-busy="true" />;

  return (
    <IntroCards
      onSkip={() => choose(DEFAULT_DISTRICT)}
      topLeft={(rememberCard) => <LanguageSelect variant="compact" onBeforeSwitch={rememberCard} />}
      lastAction={
        <button type="button" className={introPrimaryButton} onClick={() => choose(picked)}>
          {t.intro.start}
        </button>
      }
      lastExtra={<DistrictChooser value={picked} onChange={setPicked} onLocate={choose} />}
    />
  );
}
