"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DISTRICTS } from "@priceview/shared/districts";
import { useLocateDistrict } from "@/features/district-select";
import { KEYS, readStored, writeStored } from "@/shared/lib/storage";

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
    <main className="flex flex-col items-center gap-3 px-5 pt-[calc(48px+var(--sat))] pb-10 text-center">
      <img src="/icons/logo.svg" alt="알고싶은 물가" width={150} height={44} className="mb-1 h-11 object-contain" />
      <h1 className="text-24 font-extrabold text-ink-strong">우리 동네를 골라 주세요</h1>
      <p className="text-15 text-muted">고른 동네의 생필품 물가를 먼저 보여 드려요. 언제든 바꿀 수 있어요.</p>
      <button type="button" className="mt-2 h-12 rounded-full bg-active px-7 text-17 font-semibold text-on-active disabled:opacity-60" onClick={locate} disabled={busy}>
        {busy ? "위치 찾는 중…" : "내 위치로 찾기"}
      </button>
      <p className="text-14 text-muted" role="status">
        {busy ? "내 위치를 찾는 중이에요…" : message ?? ""}
      </p>
      <ul className="mt-3 grid w-full grid-cols-3 gap-2.5 [&>li:first-child]:col-span-full">
        {DISTRICTS.map((d) => (
          <li key={d.slug}>
            <Link
              href={`/${d.slug}`}
              className="flex h-12 items-center justify-center rounded-popover bg-tile text-16 font-medium shadow-raised"
              onClick={(e) => {
                e.preventDefault();
                choose(d.slug);
              }}
            >
              {d.name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
