"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DISTRICTS } from "@/lib/districts";
import { locateDistrict, locateMessage } from "@/lib/location";
import { KEYS, readStored, writeStored } from "@/lib/storage";
import s from "./StartScreen.module.scss";

export function StartScreen() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = readStored(KEYS.district);
    if (saved && DISTRICTS.some((d) => d.slug === saved)) router.replace(`/${saved}`);
    else setReady(true);
  }, [router]);

  const choose = (slug: string) => {
    writeStored(KEYS.district, slug);
    router.push(`/${slug}`);
  };

  const locate = async () => {
    setBusy(true);
    setMessage(null);
    const result = await locateDistrict();
    setBusy(false);
    if (result.ok) choose(result.district.slug);
    else setMessage(locateMessage(result.reason));
  };

  if (!ready) return <main className={s.loading} aria-busy="true" />;

  return (
    <main className={s.start}>
      <img src="/icons/logo.svg" alt="알고싶은 물가" width={150} height={44} className={s.logo} />
      <h1 className={s.title}>우리 동네를 골라 주세요</h1>
      <p className={s.lead}>고른 동네의 생필품 물가를 먼저 보여 드려요. 언제든 바꿀 수 있어요.</p>
      <button type="button" className={s.locate} onClick={locate} disabled={busy}>
        {busy ? "위치 찾는 중…" : "내 위치로 찾기"}
      </button>
      {message && (
        <p className={s.message} role="status">
          {message}
        </p>
      )}
      <ul className={s.grid}>
        {DISTRICTS.map((d) => (
          <li key={d.slug}>
            <Link
              href={`/${d.slug}`}
              className={s.district}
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
