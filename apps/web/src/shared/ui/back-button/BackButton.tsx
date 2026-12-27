"use client";
import { useRouter } from "next/navigation";
import { districtBySlug } from "@priceview/shared/districts";
import { useI18n } from "@/shared/i18n";
import { KEYS, readStored } from "@/shared/lib/storage";
import { IconButton } from "@/shared/ui/icon-button";

/**
 * Back for screens reached from several places: browser history when there is one,
 * otherwise the explicit fallback path for settings documents, or `/${우리 동네}${suffix}` / the valid viewed district.
 * Keeps the page static (no searchParams on the server).
 */
export function BackButton({ suffix = "", districtQueryParam, fallbackPath }: { suffix?: string; districtQueryParam?: string; fallbackPath?: string }) {
  const router = useRouter();
  const { t, path } = useI18n();
  return (
    <IconButton
      icon="/icons/back.svg"
      label={t.common.back}
      onClick={() => {
        if (window.history.length > 1) router.back();
        else if (fallbackPath) router.replace(path(fallbackPath));
        else {
          // Only comparisons opt in to this query context; never use an arbitrary URL segment.
          const values = districtQueryParam ? new URLSearchParams(window.location.search).getAll(districtQueryParam) : [];
          const viewed = values.length === 1 ? districtBySlug(values[0]!)?.slug : undefined;
          const saved = districtBySlug(readStored(KEYS.district) ?? "")?.slug;
          router.push(path(`/${viewed ?? saved ?? "seoul"}${suffix}`));
        }
      }}
    />
  );
}
