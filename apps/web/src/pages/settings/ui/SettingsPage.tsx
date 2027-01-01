import type { Metadata } from "next";
import Link from "next/link";
import { BackButton } from "@/shared/ui/back-button";
import { AiAssistantItem } from "./AiAssistantItem";
import { VersionItems } from "./VersionItems";
import { CreditsItem } from "./CreditsItem";
import { SponsorItem } from "./SponsorItem";
import { Breakable } from "./Breakable";
import { DataSources } from "./DataSources";
import { SettingsIcon } from "./SettingsIcon";
import { Header } from "@/shared/ui/header";
import { settingList as s } from "./settingList";
import { feedbackLinks } from "../config/feedback";
import { LanguageSelect } from "@/features/language-select";
import { getDictionary, languageAlternates, localePath, type Lang } from "@/shared/i18n";

export function settingsMetadata(lang: Lang): Metadata {
  return { title: getDictionary(lang).settings.title, alternates: languageAlternates(lang, "/settings") };
}

const PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL;

export function SettingsPage({ lang }: { lang: Lang }) {
  const t = getDictionary(lang).settings;
  return (
    <>
      <Header title={t.title} left={<BackButton suffix="" />} />
      <main>
        <div className="mx-4 mb-4">
          <LanguageSelect variant="row" />
        </div>
        <section className={s.section} aria-labelledby="settings-actions-heading">
          <h2 id="settings-actions-heading" className="sr-only">{t.guide}</h2>
          <ul className="grid grid-cols-2 gap-3">
            <li>
              <Link href={localePath(lang, "/settings/intro")} className={s.tile}>
                <SettingsIcon name="intro" />{t.intro}
              </Link>
            </li>
            <CreditsItem />
            <AiAssistantItem />
            <li>
              <Link href={localePath(lang, "/privacy")} className={s.tile} aria-label={t.privacy}>
                <SettingsIcon name="privacy" /><Breakable text={t.privacy} />
              </Link>
            </li>
          </ul>
        </section>
        <DataSources lang={lang} />
        <VersionItems reviewUrl={PLAY_STORE_URL} />
        <section className={s.section}>
          <h2 className={s.heading}>{t.policies}</h2>
          <ul className={s.list}>
            <li>
              <Link href={localePath(lang, "/settings/licenses")} className={s.item}>
                {t.licenses}<span className={s.value} aria-hidden="true">›</span>
              </Link>
            </li>
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>{t.contact}</h2>
          <ul className={s.list}>
            {feedbackLinks.map(({ key, href }) => (
              <li key={key}>
                <a href={href} className={s.item} target="_blank" rel="noreferrer">
                  {t[key]} <span className={s.value}>GitHub ›</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mx-1.5 mt-2 text-13 text-muted">{t.contactNote}</p>
        </section>
        <SponsorItem />
      </main>
    </>
  );
}
