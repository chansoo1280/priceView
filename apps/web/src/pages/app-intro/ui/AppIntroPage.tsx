"use client";
import { useRouter } from "next/navigation";
import { IntroCards, introPrimaryButton } from "@/features/app-intro";

/**
 * `/settings/intro`: the intro cards again, from 설정 > 사용자 가이드 (spec 006 FR-08).
 * No district picking here; 건너뛰기 and 닫기 return to 설정.
 */
export function AppIntroPage() {
  const router = useRouter();
  const close = () => {
    if (window.history.length > 1) router.back();
    else router.replace("/settings");
  };
  return (
    <IntroCards
      onSkip={close}
      lastAction={
        <button type="button" className={introPrimaryButton} onClick={close}>
          닫기
        </button>
      }
    />
  );
}
