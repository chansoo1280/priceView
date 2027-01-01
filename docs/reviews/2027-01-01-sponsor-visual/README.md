# 설정 개발 후원 변경 전후 화면

- 기준 원격 develop `f8bfba813b4bb0b311b5dab1948972c10e0df266`, 구현 `e0074f52ec6f5a25291b6e52d2f8fe857e17c9ea`.
- 합성 데이터 기반 실제 Next.js production build, 모바일 Chromium 390×844 CSS px, 한국어·동일 locale/DPR·동작 경로: 마포구 홈 → 설정.
- 기존 설정 390×1058, 변경 후 390×1181. 기존 네 섹션 좌표/높이 일치, 문의 하단까지 402,090 픽셀 비교에서 0픽셀 변경. 후원 영역만 123px 추가.
- `before.png`, `after.png`은 실제 화면 캡처이고 `layout-comparison.json`은 측정 원자료입니다. 사용자의 기존 스크린샷 기준선은 수정하지 않았습니다.
- 설정 및 iOS bridge E2E 22/22 PASS (후원 링크 KO/EN/JA 새 탭/정확 URL/no opener/no referrer, 320·390·1280px, Android 외부 경로 분기, iOS 비노출 포함), FSD/타입/웹 단위 37/37 PASS. 실제 Android 시스템 브라우저 전환 검사는 CI에서 실행합니다. 로컬 adb에 독립 테스트 기기가 연결되어 있지 않아 실물 설치/검사는 하지 않았습니다.
