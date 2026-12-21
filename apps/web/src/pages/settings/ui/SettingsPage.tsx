import type { Metadata } from "next";
import Link from "next/link";
import { BackButton } from "@/shared/ui/back-button";
import { AiAssistantItem } from "./AiAssistantItem";
import { VersionItems } from "./VersionItems";
import { CreditsItem } from "./CreditsItem";
import { Header } from "@/shared/ui/header";
import { settingList as s } from "./settingList";
import { feedbackLinks } from "../config/feedback";
import { LanguageSelect } from "@/features/language-select";
import { getDictionary, languageAlternates, localePath, type Lang } from "@/shared/i18n";

export function settingsMetadata(lang: Lang): Metadata {
  return { title: getDictionary(lang).settings.title, alternates: languageAlternates(lang, "/settings") };
}

const PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL;

/** 사용자 가이드 (spec 006), app info, data sources, AI assistant prompt, privacy policy, review link (renewal-plan 3-11 설정, spec 002 FR-18),
 * and 문의·버그 제보 as GitHub issue forms (last, so the rows above keep their place for Android E2E).
 * The language row is on top, its name in both languages (spec 007 FR-03). */
export function SettingsPage({ lang }: { lang: Lang }) {
  const t = getDictionary(lang).settings;
  return (
    <>
      <Header title={t.title} left={<BackButton suffix="" />} />
      <main>
        <section className={s.section}>
          <ul className={s.list}>
            <li className={`${s.item} py-1.5`}>
              <span aria-hidden="true">{getDictionary(lang).language.label}</span>
              <LanguageSelect variant="row" />
            </li>
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>{t.guide}</h2>
          <ul className={s.list}>
            <li>
              <Link href={localePath(lang, "/settings/intro")} className={s.item}>
                {t.intro} <span className={s.value}>›</span>
              </Link>
            </li>
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>{t.appInfo}</h2>
          <ul className={s.list}>
            <VersionItems />
            <li className={s.item}>
              {t.dataSource}
              <a className={s.value} href="https://data.seoul.go.kr/dataList/OA-1170/S/1/datasetView.do" target="_blank" rel="noreferrer">
                {t.dataSourceName[0]}
                <br />
                {t.dataSourceName[1]}
              </a>
            </li>
            <li className={s.item}>
              {t.cpi}
              <a className={s.value} href="https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1J22003" target="_blank" rel="noreferrer">
                {t.cpiSourceName[0]}
                <br />
                {t.cpiSourceName[1]}
              </a>
            </li>
            <li className={s.item}>
              {t.boundaries}
              <a className={s.value} href="https://github.com/southkorea/seoul-maps" target="_blank" rel="noreferrer">
                southkorea/seoul-maps
                <br />
                {t.boundariesNote}
              </a>
            </li>
            <li className={s.item}>
              {t.icons}
              <a className={s.value} href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noreferrer">
                Microsoft Fluent Emoji
                <br />
                (MIT License)
              </a>
            </li>
            <li className={s.item}>
              {t.updateCycle}
              <span className={s.value}>{t.everyWednesday}</span>
            </li>
            <CreditsItem />
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>{t.aiSection}</h2>
          <ul className={s.list}>
            <AiAssistantItem />
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>{t.policies}</h2>
          <ul className={s.list}>
            <li>
              <Link href={localePath(lang, "/privacy")} className={s.item}>
                {t.privacy} <span className={s.value}>›</span>
              </Link>
            </li>
            {PLAY_STORE_URL && (
              <li>
                <a href={PLAY_STORE_URL} className={s.item} target="_blank" rel="noreferrer">
                  {t.review} <span className={s.value}>›</span>
                </a>
              </li>
            )}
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
      </main>
    </>
  );
}
