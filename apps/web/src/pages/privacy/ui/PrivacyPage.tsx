import type { Metadata } from "next";
import { BackButton } from "@/shared/ui/back-button";
import { getDictionary, languageAlternates, type Lang } from "@/shared/i18n";
import { Header } from "@/shared/ui/header";

export function privacyMetadata(lang: Lang): Metadata {
  return { title: getDictionary(lang).settings.privacy, alternates: languageAlternates(lang, "/privacy") };
}

const docStyle =
  "px-5.5 pb-12 text-15 leading-doc [&_h2]:mt-6 [&_h2]:mb-1.5 [&_h2]:text-17 [&_h2]:text-ink-strong [&_ul]:list-disc [&_ul]:pl-4.5";

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

/**
 * Used for the web and the Play Store listing (renewal-plan 3-11, web-plan 1-2). The English and
 * Japanese pages are translations; the Korean text prevails (spec 007 FR-10, spec 008). Change all together.
 */
export function PrivacyPage({ lang }: { lang: Lang }) {
  if (lang === "en") return <PrivacyPageEn />;
  if (lang === "ja") return <PrivacyPageJa />;
  return (
    <>
      <Header title="개인정보처리방침" left={<BackButton suffix="/settings" />} />
      <main className={docStyle}>
        <p className="text-14 text-muted">시행일: 2026년 12월 3일</p>
        <p>
          알고싶은 물가(이하 &quot;앱&quot;)는 서울시가 공개한 생필품 가격 정보를 보여 주는 서비스이며, 이용자를
          식별할 수 있는 개인정보를 수집하지 않습니다.
        </p>

        <h2>1. 수집하는 정보</h2>
        <ul>
          <li>회원 가입, 로그인이 없으며 이름, 연락처, 계정 정보를 받지 않습니다.</li>
          <li>광고, 분석 도구, 추적 쿠키를 사용하지 않습니다.</li>
        </ul>

        <h2>2. 기기에만 저장하는 정보</h2>
        <ul>
          <li>선택한 동네(자치구), 즐겨찾기한 품목군, 시장 유형(전체/전통시장/대형마트), 화면 언어 선택값을 이용 중인 기기의 브라우저 저장소에만 저장합니다.</li>
          <li>이 정보는 서버로 전송되지 않으며, 앱 데이터나 브라우저 데이터를 지우면 함께 삭제됩니다.</li>
        </ul>

        <h2>3. 위치 정보</h2>
        <ul>
          <li>&quot;내 위치로 찾기&quot; 버튼을 누를 때에만 기기의 위치 권한을 요청합니다.</li>
          <li>받은 위치는 기기 안에서 어느 자치구인지 판별하는 데에만 쓰며, 서버나 제3자에게 보내거나 저장하지 않습니다.</li>
          <li>위치 권한을 허용하지 않아도 동네를 직접 골라 모든 기능을 이용할 수 있습니다.</li>
        </ul>

        <h2>4. 제3자 제공 및 위탁</h2>
        <p>개인정보를 수집하지 않으므로 제3자에게 제공하거나 처리를 위탁하지 않습니다. 화면은 Vercel을 통해 전송되며, 이 과정에서 일반적인 접속 기록(IP 주소 등)이 호스팅 업체에 남을 수 있습니다.</p>

        <h2>5. 문의</h2>
        <p>
          개인정보 관련 문의:{" "}
          {CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <a href="https://github.com/chansoo1280">github.com/chansoo1280</a>}
        </p>

        <h2>6. 변경</h2>
        <p>이 방침이 바뀌면 이 페이지에 시행일과 함께 알립니다.</p>
      </main>
    </>
  );
}

function PrivacyPageEn() {
  return (
    <>
      <Header title="Privacy Policy" left={<BackButton suffix="/settings" />} />
      <main className={docStyle} lang="en">
        <p className="text-14 text-muted">Effective date: December 3, 2026</p>
        <p className="text-14 text-muted">
          This is a translation of the Korean privacy policy. If the two differ, the Korean version prevails.
        </p>
        <p>
          Seoul Prices (the &quot;app&quot;) shows the daily necessities price data published by the Seoul Metropolitan
          Government. It does not collect any personal information that can identify you.
        </p>

        <h2>1. Information we collect</h2>
        <ul>
          <li>There is no sign-up or login. We do not ask for your name, contact details or account information.</li>
          <li>We do not use ads, analytics tools or tracking cookies.</li>
        </ul>

        <h2>2. Information kept only on your device</h2>
        <ul>
          <li>Your chosen district, favorite item groups, market type (all / traditional markets / supermarkets) and screen language are saved only in the browser storage of the device you use.</li>
          <li>This information is never sent to a server, and it is deleted when you clear the app or browser data.</li>
        </ul>

        <h2>3. Location</h2>
        <ul>
          <li>The app asks for location permission only when you tap the &quot;Use my location&quot; button.</li>
          <li>Your location is used only on your device to find which district you are in. It is never sent to a server or a third party, and never stored.</li>
          <li>You can use every feature without location permission by choosing your district yourself.</li>
        </ul>

        <h2>4. Sharing and processing by third parties</h2>
        <p>
          Since we collect no personal information, we neither share it with nor entrust its processing to third
          parties. Pages are delivered through Vercel, and ordinary access logs (such as IP addresses) may be kept by
          the hosting provider in the process.
        </p>

        <h2>5. Contact</h2>
        <p>
          Privacy questions:{" "}
          {CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <a href="https://github.com/chansoo1280">github.com/chansoo1280</a>}
        </p>

        <h2>6. Changes</h2>
        <p>If this policy changes, we will post it on this page with the new effective date.</p>
      </main>
    </>
  );
}

function PrivacyPageJa() {
  return (
    <>
      <Header title="プライバシーポリシー" left={<BackButton suffix="/settings" />} />
      <main className={docStyle} lang="ja">
        <p className="text-14 text-muted">施行日：2026年12月3日</p>
        <p className="text-14 text-muted">
          これは韓国語のプライバシーポリシーの翻訳です。内容に違いがある場合は韓国語版が優先されます。
        </p>
        <p>
          ソウル物価（以下「本アプリ」）は、ソウル市が公開している生活必需品の価格情報を表示するサービスで、利用者を特定できる個人情報は収集しません。
        </p>

        <h2>1. 収集する情報</h2>
        <ul>
          <li>会員登録やログインはありません。氏名、連絡先、アカウント情報はお尋ねしません。</li>
          <li>広告、アクセス解析ツール、トラッキング用Cookieは使用しません。</li>
        </ul>

        <h2>2. 端末内にのみ保存される情報</h2>
        <ul>
          <li>選んだ区、お気に入りの品目、市場の種類（すべて／伝統市場／大型スーパー）、表示言語は、お使いの端末のブラウザストレージにのみ保存されます。</li>
          <li>これらの情報はサーバーに送信されず、アプリまたはブラウザのデータを消去すると削除されます。</li>
        </ul>

        <h2>3. 位置情報</h2>
        <ul>
          <li>位置情報の許可は「現在地から探す」ボタンをタップしたときにだけ求めます。</li>
          <li>位置情報は、今いる区を端末内で探すためだけに使います。サーバーや第三者に送信せず、保存もしません。</li>
          <li>位置情報を許可しなくても、区を自分で選べばすべての機能を使えます。</li>
        </ul>

        <h2>4. 第三者への提供・委託</h2>
        <p>
          個人情報を収集しないため、第三者への提供や処理の委託は行いません。ページはVercelを通じて配信され、その過程でホスティング事業者が一般的なアクセスログ（IPアドレスなど）を保存する場合があります。
        </p>

        <h2>5. お問い合わせ</h2>
        <p>
          プライバシーに関するお問い合わせ：{" "}
          {CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <a href="https://github.com/chansoo1280">github.com/chansoo1280</a>}
        </p>

        <h2>6. 変更</h2>
        <p>本ポリシーを変更する場合は、新しい施行日とともにこのページでお知らせします。</p>
      </main>
    </>
  );
}
