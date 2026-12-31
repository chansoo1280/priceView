# 서울물가 React 렌더링·스크롤 성능 검토 (2026-12-31)

## 범위

개발 브랜치 616cffe와 실제 배포 v1.0.5(32c22b9f)는 apps/web 소스에 차이가 없었다. 사용자가 요청한 실제 스크롤 버벅임 및 React 전반을 검토했다. 기존 개발 폴더의 스토어 이미지 변경은 유지하고 별도 perf/home-scroll-react-20261231 worktree에서만 수정한다. iOS 추가 네이티브 검증 PR #110과 릴리스/배포는 별개다.

## 발견 및 수정

| 우선 | 기존 문제 | 조치 |
|---|---|---|
| P1 | HomeHeader 및 globals.css: 스크롤 감지→Grid 행 1fr→0fr 220ms 전환→문서 높이 및 main 위치 변경→최하단 scrollY clamp. 짧은 역방향 이동에서도 통계가 강제로 다시 나타난다. | 제목/지역/위치/설정/검색만 sticky, 나머지 통계는 일반 흐름. CSS 높이 및 패딩 애니메이션과 스크롤 이벤트 제거. IntersectionObserver로 표면 모서리/그림자만 선택, ResizeObserver로 실제 sticky 조작 높이의 scroll-padding 유지. |
| P2 | usePriceSearch는 300ms 지연 결과를 계산하고 PriceSearchInput은 별도로 즉시 검색한다. 전달된 filteredItems가 무시되어 중복 계산 및 가짜 aria-busy, timer 렌더링이 발생한다. | 한 곳에서 동기 결과를 계산하여 전달하고 타이머/가짜 로딩 제거. 검색 순위, 결과 8개 상한, 키보드 및 IME 처리 유지. |
| P2 | CategoryBrowser의 터치·scroll rAF마다 동일한 panel offsetHeight, clientWidth, scrollLeft를 다수 측정하고 동일한 transition/height를 반복 대입. | 패널 자연 높이를 마운트/ResizeObserver에서 갱신하여 캐시, 이벤트당 폭/좌표 읽기 1회, 이동 시작 시 transition 해제와 높이 실제 변경 시만 대입. 지나가는 패널 보존, 도착 후 180ms 축소, 빠른 재탭 및 reduced-motion 기존 규칙 유지. |

## 실측

배포 /mapo와 격리된 실제 Next.js production build /mapo를 같은 PC 별도 headless Chromium Pixel 7 (412×839, CPU 4배 감속)에서 순차 검사했다. 양쪽 기준일/표시 수치 및 초기 전체 높이(1305px), main 문서 좌표(253.98px)는 동일했다. 실기기 Android/iOS 벤치마크는 아니다.

| 세로 스크롤 | 기존 | 수정 |
|---|---:|---:|
| 최하단 스크롤 경로 | 0→466→392→357→352 | 0→466 |
| 최하단 전체 문서 높이 | 1305→1191 | 1305 고정 |
| 위 25px 입력 시 실제 리스트 이동 | 139px | 25px |
| 최하단/위25/아래25 layout 횟수 | 5/7/7 | 0/0/0 |
| 해당 프레임 간격 p95 | 67/50/50ms | 17/17/17ms |
| 최대 프레임 간격 | 83/83/83ms | 17/17/17ms |

터치 인접 카테고리 이동 4회(채소↔과일)의 getter 호출 수는 offsetHeight 106~108→0회, clientWidth 203~207→35~55회, scrollLeft 149~152→35~55회 감소했다. 최종 패널/트랙 높이 840/1001px 일치. 기존 p95 17~33ms/수정 17ms로 원래도 대체로 60fps였으므로 심각한 프레임 병목으로 과장하지 않는다. 실제로 필요한 전환 레이아웃 11/1회는 유지했다.

## 검토했으나 수정할 이유가 부족한 부분

- 홈 패널 7개, 타일 45개, DOM 397개: 전체 상주가 곧 병목은 아니다. Panel memo 및 panels 메모화, inert 접근성, scroll-snap 유지. 목록 가상화 불필요.
- GroupView는 시장 탭 변경 시 가격 없는 항목을 하단 정렬하는 소규모 배열. PriceChart는 dynamic import/SSR 비활성화 및 실제 열린 카드만 렌더, 12개월 점과 애니메이션 비활성화: 유지.
- DistrictPriceList는 최대 25개 자치구와 단순 축 계산, 실제 HTML table: 가상화/무조건 memo 불필요.
- localStorage는 useSyncExternalStore 문자열 스냅샷으로 값이 변경될 때만 재렌더. 모든 key listener를 호출하나 소수 화면 구독자에 불과하다. scale 문제가 측정될 때 key별 구독 검토.
- LangContext는 고정 언어 primitive이고 useI18n 반환은 memo. NativeBridge/UpdateProvider/ConnectionBanner 이벤트 수명·정리 및 async 갱신 합치기 양호. 설정/가격 동향 dialog와 시작 가이드 목록은 작으며 필요할 때만 사용자 상호작용. 전체 일괄 memo/컴포넌트 분리는 오히려 복잡성을 늘릴 수 있다.

## 검증

- 신규 사용자 E2E를 실제 배포판에 적용: 기존 main 문서좌표·높이 불변 조건 RED, 기존 aria-busy가 ["false","true","false","true"]로 바뀌는 가짜 로딩 RED.
- 수정된 production build: 홈 15/15 PASS(스크롤, 모달, 검색, 이전 패널 잘림/최종 높이, 즐겨찾기, 지역, keyboard, native back 모의).
- 전체 workspace TypeScript/단위 검사 및 Next 263/263 정적 페이지 생성 PASS.
- 의도적인 UX 변경: 통계는 중간 위치에서 위로 조금 스크롤한다고 강제 표시하지 않으며 상단 복귀 시 자연스럽게 표시. 이 사유와 새 E2E 기준을 DESIGN.md 및 home-ux-specification.md에 명시했다.
- 전체 Web E2E 105/105 PASS (1.9분). 별도 반응형 검증: 320/390/1280px × 한국어/영어/일본어 9 조합에서 가로 넘침 없음, reduced-motion 상태로 내려도 고정 조작 높이/문서 높이 불변, 스크롤 하단에서 검색창→Tab으로 가격 동향 버튼이 실제 sticky 영역 밖으로 스크롤되고 초점을 얻는다.
