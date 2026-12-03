"use client";
import { useRouter } from "next/navigation";
import { KEYS, readStored } from "@/lib/storage";
import { IconButton } from "./IconButton";

/**
 * Back for screens reached from several places: browser history when there is one,
 * otherwise `/${우리 동네}${suffix}`. Keeps the page static (no searchParams on the server).
 */
export function BackButton({ suffix }: { suffix: string }) {
  const router = useRouter();
  return (
    <IconButton
      icon="/icons/back.svg"
      label="뒤로"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(`/${readStored(KEYS.district) ?? "seoul"}${suffix}`);
      }}
    />
  );
}
