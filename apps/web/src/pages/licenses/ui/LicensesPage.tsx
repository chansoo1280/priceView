import type { Metadata } from "next";
import { BackButton } from "@/shared/ui/back-button";
import { Header } from "@/shared/ui/header";
import { getDictionary, languageAlternates, type Lang } from "@/shared/i18n";
import { LicenseText } from "./LicenseText";

const groups = [
  ["appAssets", "app-assets"],
  ["webRuntime", "web-runtime"],
  ["android", "android"],
  ["androidEmbedded", "android-embedded"],
  ["ios", "ios"],
  ["serverBuild", "server-build"],
] as const;

export function licensesMetadata(lang: Lang): Metadata {
  return { title: getDictionary(lang).settings.licenses, alternates: languageAlternates(lang, "/settings/licenses") };
}

export function LicensesPage({ lang }: { lang: Lang }) {
  const { settings, licenses: t } = getDictionary(lang);
  return (
    <>
      <Header title={settings.licenses} left={<BackButton fallbackPath="/settings" />} />
      <main className="mx-4 mb-12 space-y-3 text-15 leading-doc">
        <p className="px-1 text-muted">{t.description}</p>
        {groups.map(([key, file]) => (
          <LicenseText key={key} title={t[key]} url={`/licenses/${file}.txt`}
            loading={t.loading} failed={t.failed} fullText={t.fullText} />
        ))}
      </main>
    </>
  );
}
