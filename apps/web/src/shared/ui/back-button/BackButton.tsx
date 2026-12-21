"use client";
import { useRouter } from "next/navigation";
import { useI18n } from "@/shared/i18n";
import { KEYS, readStored } from "@/shared/lib/storage";
import { IconButton } from "@/shared/ui/icon-button";

/**
 * Back for screens reached from several places: browser history when there is one,
 * otherwise `/${우리 동네}${suffix}`. Keeps the page static (no searchParams on the server).
 */
export function BackButton({ suffix }: { suffix: string }) {
  const router = useRouter();
  const { t, path } = useI18n();
  return (
    <IconButton
      icon="/icons/back.svg"
      label={t.common.back}
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(path(`/${readStored(KEYS.district) ?? "seoul"}${suffix}`));
      }}
    />
  );
}
