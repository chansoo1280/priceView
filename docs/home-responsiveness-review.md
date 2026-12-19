# 홈 화면 반응성 리뷰 (2026-12-09)

코드는 고치지 않았고, 원인과 수정 방향만 정리했다.

1. 카테고리 탭 이동 버벅임
2. 위치 버튼을 눌러도 반응이 안 보임

---

# 1. 카테고리 탭 이동 버벅임

대상: 홈 화면(`/[gu]`) 아래 품목 분류 탭과 아이콘 그리드, `apps/web/components/CategoryBrowser.tsx`.

## 결론

탭을 누르면 패널이 부드럽게 옆으로 스크롤되는데, 스크롤이 지나가는 **중간 패널마다 그 탭이 잠깐씩 선택**된다.
그래서 탭 강조가 사이 탭들을 차례로 훑고 가고, 그때마다 탭 줄이 순간 이동하며, 그리드 전체가 다시 그려진다.
이것이 "약간 버벅이는" 느낌의 주원인이다.

## 재현 결과

가짜 데이터(분류 7개, 분류당 8개)로 컴포넌트만 띄워 Playwright(Chromium, 390px)로 탭을 누르고 `aria-selected` 변화를 기록했다.
(클라우드에서는 운영 사이트 접속이 막혀 있어 실제 사이트·기기로는 확인하지 못함.)

| 동작 | 선택된 탭이 바뀐 순서 |
|---|---|
| 채소 → 마지막 탭(생활용품) | 생활용품 → **채소 → 과일 → 수산물 → 육류 → 곡물 → 가공식품** → 생활용품 (8번) |
| 생활용품 → ★ 즐겨찾기 | 즐겨찾기 → **생활용품 → 가공식품 → … → 채소** → 즐겨찾기 (9번) |

누른 탭이 먼저 켜졌다가 원래 탭으로 되돌아간 뒤, 사이 탭을 하나씩 거쳐 다시 도착한다.
아래 수정안을 적용한 같은 측정에서는 두 경우 모두 **1번**(누른 탭만)으로 줄었다.

## 원인 상세

1. **프로그램 스크롤 중에도 `onScroll`이 탭을 바꿈** (주원인)
   `show()`가 `setActive(key)` 후 `scrollTo({ behavior: "smooth" })`를 부른다. 스크롤 중 `onScroll`이
   `Math.round(scrollLeft / clientWidth)`로 현재 위치의 패널을 계산해 `setActive`를 다시 부르므로,
   첫 프레임에 원래 탭으로 돌아가고 이후 지나가는 패널마다 탭이 바뀐다.
2. **탭이 바뀔 때마다 탭 줄이 순간 이동**
   `active`가 바뀔 때마다 `scrollIntoView({ inline: "center" })`(기본값이 즉시 이동)가 실행돼 탭 줄이 사이 탭으로 툭툭 점프한다.
   탭 배경의 `transition-[background] duration-200`도 사이 탭마다 켜졌다 꺼지며 깜빡임처럼 보인다.
   또 `scrollIntoView`는 탭 줄만이 아니라 페이지 세로 스크롤도 움직일 수 있다(`block: "nearest"`).
3. **그리드 전체 재렌더**
   패널 목록이 컴포넌트 안에 바로 그려져 있어, `active`가 한 번 바뀔 때마다 모든 패널의 타일(링크·이미지·그림자)을
   React가 다시 비교한다. 1번 때문에 탭 한 번에 이것이 8~9번 일어나고, 이 작업이 스크롤 애니메이션과 같은 메인 스레드에서
   돌아 저사양 안드로이드 WebView에서 프레임이 끊긴다.
4. **`onScroll` 무제한 호출** (부차)
   스크롤 이벤트마다 계산한다. `setActive`는 값이 바뀔 때만 렌더하므로 영향은 작지만, 프레임당 1회로 묶는 게 낫다.

원인이 아닌 것: 그래프(Recharts)는 `isAnimationActive={false}`로 애니메이션이 꺼져 있다.
시장 유형 탭(`MarketTypeTabs`)은 애니메이션이 없다. 패널 이동 자체는 CSS scroll-snap이라 transform/레이아웃 애니메이션 문제는 없다.

## 수정 방향 (검증한 안)

패치: 프로젝트 파일 `patches/category-tab-jank-fix.diff` (CategoryBrowser.tsx 한 파일, 저장소에는 넣지 않음)

1. 탭을 눌렀을 때 목표 패널 번호를 ref에 저장하고, 스크롤이 끝날 때까지(`onScrollEnd`, 구형 WebView는 목표 위치 도달) `onScroll`이 탭을 바꾸지 않게 한다. 사용자가 터치·휠로 끼어들면 해제.
2. `onScroll`은 `requestAnimationFrame`으로 프레임당 1회만 계산.
3. 패널을 `memo` 컴포넌트로 분리하고 `panels`를 `useMemo`로 만들어 탭이 바뀌어도 타일은 다시 렌더하지 않음.
4. `scrollIntoView` 대신 탭 줄만 `scrollTo({ behavior: "smooth" })`로 가운데 맞춤(페이지는 안 움직임).
5. 덤: 트랙에 `overscroll-x-contain`(가로 끝에서 브라우저 뒤로가기 제스처·바운스 방지), `prefers-reduced-motion`이면 즉시 이동.

적용 시 확인할 것: 기존 e2e `home.spec.ts`(탭 클릭 후 선택·패널 보임), `offline.spec.ts`(즐겨찾기 탭), 실기기에서 스와이프로 탭이 따라오는지.

---

# 2. 위치 버튼을 눌러도 반응이 안 보임

대상: 홈 상단 동네 선택 옆 위치 버튼. `components/DistrictPicker.tsx`, `components/IconButton.tsx`, `shared/lib/location.ts`(`useLocateDistrict`).

## 결론

버튼을 누른 뒤 결과가 나올 때까지 화면에 아무 변화가 없고, 가장 흔한 경우(지금 보고 있는 동네가 내 위치와 같을 때)에는 끝나고 나서도 아무 변화가 없다.

## 원인 상세

1. **로딩 상태가 화면에 안 보임**
   `useLocateDistrict`는 `busy` 상태를 갖고 있지만, 홈의 `DistrictPicker`는 이것을 `IconButton`의 `aria-label`("위치 찾는 중")에만 넘긴다.
   `IconButton`에는 로딩·비활성 표시가 없어 아이콘·색이 그대로다. (시작 화면 `StartScreen`은 같은 훅으로 "위치 찾는 중…" 문구와 `disabled`를 보여 주므로 반응이 있다.)
2. **기다리는 시간이 길 수 있음**
   위치 찾기는 권한 확인 → `getCurrentPosition`(웹·앱 모두 `timeout: 10_000`, 최대 10초) → `/geo/seoul-districts.json`(약 31KB) 내려받기 순서라 (2026-12-20부터 높은 정확도 8초 + 실패 시 한 번 더 8초, 경계 파일 약 150KB: [스펙 005](specs/005-precise-location/specification.md)),
   GPS가 늦거나 캐시된 위치가 없으면 수 초 동안 무반응으로 보인다.
3. **같은 동네면 끝나도 아무 일도 없음**
   찾은 구가 지금 동네와 같으면 `go()`가 `slug !== current`일 때만 이동하므로 이동도, 메시지도 없다. 홈은 보통 우리 동네(=내 위치)라 이 경우가 가장 흔하다.
4. **다른 동네로 이동할 때도 중간 표시 없음**
   `router.push(`/${slug}`)` 후 새 페이지 데이터(RSC)를 받는 동안 이전 화면이 그대로다. `app/[gu]/loading.tsx`가 없고, select로 이동하므로 미리 불러오기(prefetch)도 없다.
   페이지 자체는 정적 생성(`revalidate = false`)이라 빠른 편이지만 모바일 네트워크의 WebView에서는 체감 지연이 생긴다.
5. **로딩 중 다시 누를 수 있음**
   버튼이 `disabled`가 아니라 여러 번 누르면 위치 요청이 겹쳐 실행된다.

## 개선안

1. `IconButton`에 `busy`(또는 `disabled`) 속성을 추가하고, 로딩 중에는 아이콘 대신 작은 스피너(또는 아이콘 회전·흐리게)와 `disabled`, `aria-busy`를 준다. 스피너 색·크기는 `globals.css` 토큰 사용.
2. 버튼 아래 기존 메시지 줄(`role="status"`)에 로딩 중 "내 위치를 찾는 중이에요…"를 보여 준다. 화면 읽기 프로그램에도 전달된다.
3. 찾은 구가 지금 동네와 같으면 "지금 보고 있는 ○○구가 내 위치예요." 같은 확인 메시지를 2~3초 보여 준다. 다른 구면 "○○구로 이동해요"를 보여 준 뒤 이동.
4. 이동 중 표시: `router.push`를 `useTransition`의 `startTransition` 안에서 호출하고 `isPending` 동안에도 로딩 표시를 유지한다(같은 처리로 select 변경 시에도 피드백이 생김). 또는 `app/[gu]/loading.tsx`로 간단한 스켈레톤.
5. 최소 표시 시간(약 300ms)을 두면 캐시된 위치로 즉시 끝날 때 스피너가 번쩍이는 것을 막을 수 있다.

적용 시 확인할 것: `e2e/start.spec.ts`의 위치 시나리오(버튼 이름 "내 위치로 찾기"를 쓰므로 홈 버튼 이름 변경과는 무관), 안드로이드 E2E의 위치 권한 흐름, 권한 거부 시 메시지가 로딩 문구를 대체하는지.
