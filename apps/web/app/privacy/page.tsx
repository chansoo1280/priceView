import type { Metadata } from "next";
import { BackButton } from "@/components/BackButton";
import { Header } from "@/components/Header";

export const metadata: Metadata = { title: "개인정보처리방침" };

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

/** Used for the web and the Play Store listing (renewal-plan 3-11, web-plan 1-2). */
export default function PrivacyPage() {
  return (
    <>
      <Header title="개인정보처리방침" left={<BackButton suffix="/settings" />} />
      <main className="px-5.5 pb-12 text-15 leading-doc [&_h2]:mt-6 [&_h2]:mb-1.5 [&_h2]:text-17 [&_h2]:text-ink-strong [&_ul]:list-disc [&_ul]:pl-4.5">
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
          <li>선택한 동네(자치구), 즐겨찾기한 품목군, 시장 유형(전체/전통시장/대형마트) 선택값을 이용 중인 기기의 브라우저 저장소에만 저장합니다.</li>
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
