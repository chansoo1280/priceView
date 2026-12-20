import type { Metadata } from "next";
import Link from "next/link";
import { BackButton } from "@/shared/ui/back-button";
import { AiAssistantItem } from "./AiAssistantItem";
import { VersionItems } from "./VersionItems";
import { CreditsItem } from "./CreditsItem";
import { Header } from "@/shared/ui/header";
import { settingList as s } from "./settingList";
import { feedbackLinks } from "../config/feedback";

export const metadata: Metadata = { title: "설정" };

const PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL;

/** 사용자 가이드 (spec 006), app info, data sources, AI assistant prompt, privacy policy, review link (renewal-plan 3-11 설정, spec 002 FR-18),
 * and 문의·버그 제보 as GitHub issue forms (last, so the rows above keep their place for Android E2E). */
export function SettingsPage() {
  return (
    <>
      <Header title="설정" left={<BackButton suffix="" />} />
      <main>
        <section className={s.section}>
          <h2 className={s.heading}>사용자 가이드</h2>
          <ul className={s.list}>
            <li>
              <Link href="/settings/intro" className={s.item}>
                앱 소개 보기 <span className={s.value}>›</span>
              </Link>
            </li>
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>앱 정보</h2>
          <ul className={s.list}>
            <VersionItems />
            <li className={s.item}>
              데이터 출처
              <a className={s.value} href="https://data.seoul.go.kr/dataList/OA-1170/S/1/datasetView.do" target="_blank" rel="noreferrer">
                서울 열린데이터광장
                <br />
                생필품 농수축산물 가격 정보
              </a>
            </li>
            <li className={s.item}>
              소비자물가지수
              <a className={s.value} href="https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1J22003" target="_blank" rel="noreferrer">
                국가통계포털(KOSIS)
                <br />
                시도별 소비자물가지수
              </a>
            </li>
            <li className={s.item}>
              자치구 경계
              <a className={s.value} href="https://github.com/southkorea/seoul-maps" target="_blank" rel="noreferrer">
                southkorea/seoul-maps
                <br />
                (통계청 2013, Apache-2.0)
              </a>
            </li>
            <li className={s.item}>
              품목 아이콘
              <a className={s.value} href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noreferrer">
                Microsoft Fluent Emoji
                <br />
                (MIT License)
              </a>
            </li>
            <li className={s.item}>
              갱신 주기
              <span className={s.value}>매주 수요일</span>
            </li>
            <CreditsItem />
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>AI 비서</h2>
          <ul className={s.list}>
            <AiAssistantItem />
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>약관 및 정책</h2>
          <ul className={s.list}>
            <li>
              <Link href="/privacy" className={s.item}>
                개인정보처리방침 <span className={s.value}>›</span>
              </Link>
            </li>
            {PLAY_STORE_URL && (
              <li>
                <a href={PLAY_STORE_URL} className={s.item} target="_blank" rel="noreferrer">
                  리뷰 남기기 <span className={s.value}>›</span>
                </a>
              </li>
            )}
          </ul>
        </section>
        <section className={s.section}>
          <h2 className={s.heading}>문의</h2>
          <ul className={s.list}>
            {feedbackLinks.map(({ label, href }) => (
              <li key={label}>
                <a href={href} className={s.item} target="_blank" rel="noreferrer">
                  {label} <span className={s.value}>GitHub ›</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mx-1.5 mt-2 text-13 text-muted">GitHub 이슈로 받아요. 글은 누구나 볼 수 있으니 개인정보는 적지 말아 주세요.</p>
        </section>
      </main>
    </>
  );
}
