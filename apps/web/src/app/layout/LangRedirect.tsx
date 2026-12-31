"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { isLang, localePath, splitLangPath, useLang } from "@/shared/i18n";
import { KEYS, readStored, restoreNativeStorage } from "@/shared/lib/storage";

/**
 * A saved language wins over the address (docs/specs/007-english-support FR-02-4): someone who
 * chose English and opens a Korean link (a shared link, the saved 우리 동네 home) lands on the same
 * page in English, and the other way round. Nothing saved = the address decides.
 */
export function LangRedirect() {
  const lang = useLang();
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    void restoreNativeStorage().then(() => {
    if (cancelled) return;
    const saved = readStored(KEYS.lang);
    if (!isLang(saved) || saved === lang) return;
    const { path } = splitLangPath(pathname);
    router.replace(localePath(saved, path) + window.location.search);
    });
    return () => { cancelled = true; };
  }, [lang, pathname, router]);
  return null;
}
