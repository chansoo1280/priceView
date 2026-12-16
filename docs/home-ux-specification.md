# 홈 화면 UX 개선 스펙 (home-ux)

기존 리뷰: `docs/home-responsiveness-review.md` (2026-12-09, 원인과 수정 방향만 정리, 코드는 미수정)

## 목적

홈 화면(`/[gu]`)의 두 가지 상호작용이 사용자에게 즉각적이고 명확한 피드백을 주도록 만든다.

1. 카테고리 탭 이동: 탭을 누를 때 버벅임 없이, 선택된 탭과 패널이 동기화되어 부드럽게 이동한다.
2. 위치 버튼: 누른 후 결과를 기다리는 동안 사용자가 "아무 일도 일어나지 않는지" 알 수 있도록 로딩/완료/이동 중 피드백을 보여 준다.

## Desired State (어떻게 되어야 하는가)

### 1. 카테고리 탭 이동 (`apps/web/components/CategoryBrowser.tsx`)

- 사용자가 탭을 누르면, 해당 탭이 즉시 `aria-selected`로 표시되고 연결된 패널로 부드럽게 스크롤된다.
- 프로그램 스크롤 도중에는 `onScroll`이 탭을 바꾸지 않는다. 스크롤이 끝난 후에만 최종 도착지 탭이 선택된다. 사용자가 터치·휠로 끼어들면 즉시 해제되어 사용자 의도를 따른다.
- 스크롤 계산은 프레임당 최대 1회로 제한된다(`requestAnimationFrame` 또는 동등한 얽힘 방지).
- 탭 줄(인디케이터)은 선택된 탭을 따라 부드럽게 가운데 정렬되며, 페이지의 세로 스크롤을 유발하지 않는다(`scrollIntoView`의 `block: "nearest"` 사용 안 함).
- `prefers-reduced-motion` 미디어 쿼리에 따라 애니메이션 없이 즉시 이동한다.
- 트랙 양 끝에서 브라우저 뒤로가기 제스처·바운스가 촉발되지 않도록 가로 오버스크롤을 제어한다(`overscroll-x-contain` 또는 동등).
- 탭이 바뀌어도 그리드 타일(링크·이미지·그림자)은 불필요하게 재렌더링되지 않는다(패널 분리 `memo`, `panels` `useMemo` 등).
- Playwright(Chromium, 390px)로 탭 클릭 시 `aria-selected` 변화가 누른 탭 1회로만 기록된다.

### 2. 위치 버튼 (`apps/web/components/DistrictPicker.tsx`, `apps/web/components/IconButton.tsx`, `shared/lib/location.ts`)

- 버튼을 누르면 즉시 시각적 로딩 상태가 표시된다: 아이콘 대신 스피너(또는 아이콘 회전·흐림), 버튼 `disabled`, `aria-busy="true"`.
- 버튼 아래 `role="status"` 메시지 줄에 "내 위치를 찾는 중이에요…"가 표시되어 화면 읽기 프로그램에도 전달된다.
- 로딩 중에는 버튼을 다시 눌러도 위치 요청이 중복 실행되지 않는다(`disabled`).
- 찾은 구가 지금 보고 있는 동네와 같으면, 이동 없이 확인 메시지("지금 보고 있는 ○○구가 내 위치예요.")를 2~3초 표시한다.
- 다른 구면 "○○구로 이동해요" 메시지를 표시한 뒤 `router.push`로 이동한다.
- 페이지 이동 중(`router.push` 후 새 페이지 데이터 수신 전)에는 이전 화면이 그대로 남지 않고, `isPending` 유지 또는 `app/[gu]/loading.tsx` 스켈레톤으로 이동 중임을 표시한다.
- 캐시된 위치로 즉시 끝난 경우 스피너가 번쩍이지 않도록 최소 표시 시간(약 300ms)을 둔다.
- 위치 권한 거부·불가능·서울 밖 등 실패 시, 로딩 문구 대신 해당 사유 메시지(`docs/home-responsiveness-review.md`의 `MESSAGES`와 동일)를 표시한다.

## Acceptance Criteria (검증 기준)

- [ ] `home.spec.ts` 기존 e2e: 탭 클릭 후 선택 상태 표시 및 패널 보임이 여전히 동작한다.
- [ ] `offline.spec.ts` 기존 e2e: 즐겨찾기 탭 동작에 회귀가 없다.
- [ ] Playwright(Chromium, 390px)로 탭 클릭 시 `aria-selected` 변화가 누른 탭만 1회 기록된다.
- [ ] 위치 버튼 클릭 후 `aria-busy="true"`와 `disabled`가 적용되고, 로딩 메시지가 `role="status"`에 표시된다.
- [ ] 같은 동네를 찾은 경우 확인 메시지가 표시되고 페이지 이동이 일어나지 않는다.
- [ ] 다른 동네를 찾은 경우 이동 안내 메시지 후 페이지가 이동한다.
- [ ] 권한 거부 시 에러 메시지가 로딩 문구를 대체하여 표시된다.
- [ ] 실기기(안드로이드 WebView)에서 스와이프로 탭이 따라오는 동작이 유지된다.

## Out of Scope (나중에 구현 예정)

- 카테고리 그리드의 가상 스크롤링(Windowing). 현재 패널 수(분류 7개, 분류당 8개)에서는 불필요.
- 위치 찾기 결과를 영구 저장(캐시)하는 기능. `maximumAge`는 이미 `shared/lib/location.ts`에서 처리 중.
- `DistrictPicker`를 서버 컴포넌트로 분리하여 클라이언트에 `picker` prop으로 주입하는 리팩토링(`docs/refactoring-report.md` 참고).

## Open Questions

없음 (리뷰 문서의 원인 분석과 수정 방향이 코드와 대조 검증됨)
