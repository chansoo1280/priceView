# 구현 계획: 홈 화면 UX 개선 (home-ux)

기반 스펙: `docs/home-ux-specification.md`
기존 리뷰: `docs/home-responsiveness-review.md`

## Goal

홈 화면(`/[gu]`)의 카테고리 탭 이동 버벅임을 제거하고, 위치 버튼 누름 시 로딩/완료/이동 중 즉시 피드백을 제공한다.

## Architecture

두 영역을 독립적으로 수정하되, 공통 패턴은 최대한 단순화한다.

1. **CategoryBrowser.tsx**: 탭 클릭 시 `active` 변경과 패널 스크롤을 동기화하되, 프로그램 스크롤 도중에는 `onScroll`이 `setActive`를 호출하지 않도록 `isScrolling` ref로 가드한다. `onScroll`은 `requestAnimationFrame`으로 프레임당 1회만 계산한다. 탭 줄은 `scrollIntoView` 대신 트랙 기반 `scrollTo({behavior:"smooth"})`로만 이동시켜 페이지 세로 스크롤을 유발하지 않는다. 패널은 `React.memo` 컴포넌트로 분리하고 `panels`는 `useMemo`로 고정해 탭 전환 시 불필요한 타일 재렌더를 막는다. `prefers-reduced-motion`은 즉시 이동, 트랙에는 `overscroll-x-contain`을 적용한다.

2. **IconButton.tsx**: `busy`(boolean)와 `disabled` props를 추가한다. `busy`일 때는 아이콘을 CSS 스피너로 교체(또는 회전·흐림 처리), `aria-busy="true"`를 설정하고 버튼을 비활성화한다. 스피너는 `globals.css` 토큰 색·크기를 사용한다.

3. **DistrictPicker.tsx**: `useLocateDistrict`의 `busy`를 `IconButton`의 `busy` prop에 바인딩하고, 버튼 아래 `role="status"` 메시지 줄에 로딩/완료/이동 중 문구를 표시한다. `locate()` 중에는 버튼이 `disabled`이므로 중복 클릭을 원천 차단한다. 찾은 구가 현재와 같으면 확인 메시지를 2~3초 표시 후 사라지게 하고, 다른 구면 이동 안내 메시지 후 `router.push`를 호출한다. `useTransition`의 `isPending`으로 페이지 이동 중 피드백을 유지한다(또는 `app/[gu]/loading.tsx` 생성).

4. **shared/lib/location.ts**: `useLocateDistrict`의 `locate()`에 `busy` 중 재호출 방지 가드를 추가해(이중 안전장치) 중복 위치 요청을 막는다.

## Tech Stack

- Next.js 16.5 (App Router, React 19), TypeScript 6
- Tailwind CSS 4 (globals.css 토큰 사용)
- Playwright 1.65.1 (E2E: `home.spec.ts`, `offline.spec.ts`, `start.spec.ts`)
- Vitest/tsx (`tsx --test test/*.test.ts`, 단위 테스트는 `compute.test.ts` 1개만 존재)

## Files

### Modify

| 파일 | 변경 내용 | 라인(참조) |
|---|---|---|
| `apps/web/components/CategoryBrowser.tsx` | `isScrolling` ref 가드, rAF 얽힘 방지, `scrollIntoView` → 트랙 `scrollTo`, 패널 `memo`/ `useMemo`, `overscroll-x-contain`, `prefers-reduced-motion` | 27-49, 75-94 |
| `apps/web/components/IconButton.tsx` | `busy`/`disabled` prop 추가, 스피너 렌더링, `aria-busy` | 5-33 |
| `apps/web/components/DistrictPicker.tsx` | `busy`→`IconButton` 바인딩, `role="status"` 메시지, 같은 동네/다른 동네 분기, `useTransition` | 17-48 |
|| `apps/web/shared/lib/location.ts` | `locate()` 내부 `busy` 가드(중복 호출 방지) | 125-136 |

### Create (선택)

| 파일 | 변경 내용 | 비고 |
|---|---|---|
| `apps/web/app/[gu]/loading.tsx` | 페이지 이동 중 스켈레톤 로딩 | `useTransition` 대안. spec에서 "또는"으로 제시됨. 구현 시 하나만 선택. |

### Plans (이 문서 자체)

| 파일 | 내용 |
|---|---|
| `docs/home-ux-implementation-plan.md` | 이 계획 문서 |

## Tasks

각 task는 2-5분 단위로 분해하며, 순서대로 실행한다. 구현 단계에서는 한 task를 마치고 typecheck/e2e를 돌려 확인한다.

### Phase 1: IconButton busy/disabled 지원

1. `IconButton.tsx` Props에 `busy?: boolean`, `disabled?: boolean` 추가.
2. `busy`일 때 아이콘 대신 CSS 스피너(`@keyframes spin`, `globals.css` 토큰 색) 렌더링, `aria-busy="true"`, `disabled` 적용.
3. `disabled`일 때는 `onClick` 미발생(이미 HTML 속성으로 처리됨), 스타일 흐림/불투명도 조정.
4. `pnpm --filter @priceview/web typecheck` 실행.

### Phase 2: DistrictPicker 위치 버튼 피드백

5. `DistrictPicker.tsx`에서 `IconButton`에 `busy={busy}` 전달, `disabled={busy}`.
6. 메시지 줄(`role="status"`)에 로딩 중 "내 위치를 찾는 중이에요…" 표시.
7. `locate()` 완료 후 같은 동네면 확인 메시지("지금 보고 있는 ○○구가 내 위치예요.") 2~3초 표시 후 제거, 이동 없음.
8. 다른 구면 "○○구로 이동해요" 표시 후 `router.push`.
9. `useTransition`(`startTransition`)로 `router.push` 감싸고 `isPending` 동안 로딩 유지.
10. `pnpm --filter @priceview/web typecheck` 실행.

### Phase 3: shared/lib/location.ts 중복 호출 방지

11. `useLocateDistrict`의 `locate()`에서 `busy`면 조기 리턴(이중 안전장치). (`shared/lib/location.ts`)
12. `pnpm --filter @priceview/web typecheck` 실행.

### Phase 4: CategoryBrowser 탭 버벅임 수정

13. `show()`에서 `isScrolling` ref를 `true`로 설정, 스크롤 완료(`onScrollEnd` 또는 목표 위치 도달) 시 `false`로 해제. 사용자 터치·휠 이벤트(`wheel`, `touchstart`) 시 즉시 해제.
14. `onScroll`을 `requestAnimationFrame`으로 래핑해 프레임당 1회만 계산.
15. 탭 줄 이동: `scrollIntoView` 제거, 트랙 기준 `scrollTo({behavior:"smooth"})`로 가운데 정렬.
16. 패널 `<ul>`을 `React.memo` 컴포넌트로 분리, `panels`를 `useMemo`로 고정.
17. 트랙에 `overscroll-x-contain` 클래스 추가, `prefers-reduced-motion` media query로 `behavior:"auto"`(즉시 이동).
18. `pnpm --filter @priceview/web typecheck` 실행.

### Phase 5: 검증

19. `pnpm --filter @priceview/web e2e` — `home.spec.ts`(탭 클릭 선택·패널 보임), `offline.spec.ts`(즐겨찾기 탭), `start.spec.ts`(위치 시나리오: "내 위치로 찾기" 버튼, role="status" 메시지, URL 변경).
20. Playwright(Chromium, 390px)로 탭 클릭 시 `aria-selected` 변화가 누른 탭 1회만 기록되는지 수동/자동 측정(리뷰 문서 재현).
21. `pnpm --filter @priceview/web test` (단위 테스트 — 기존 `compute.test.ts` 회귀 확인).
22. `pnpm -r typecheck` (모노레포 전체).

## Tests / Validation

실행 명령어 (실제 `package.json` scripts 기반):

| 목적 | 명령어 | 작업 디렉터리 | 예상 출력 |
|---|---|---|---|
| 타입 체크 (웹 앱) | `pnpm --filter @priceview/web typecheck` | `C:\Github\priceView` | `No errors` / 종료 코드 0 |
| 타입 체크 (전체) | `pnpm -r typecheck` | `C:\Github\priceView` | 모든 워크스페이스 통과 |
| 단위 테스트 | `pnpm --filter @priceview/web test` | `C:\Github\priceView` | `compute.test.ts` 통과 |
| E2E (홈/오프라인/시작) | `pnpm --filter @priceview/web e2e` | `C:\Github\priceView` | `home.spec.ts`, `offline.spec.ts`, `start.spec.ts` 모두 pass |
| E2E 보고서 | `pnpm --filter @priceview/web e2e:report` | `C:\Github\priceView` | HTML 보고서 생성 |

기존 e2e 앵커(코드에서 재확인됨):

- `home.spec.ts:18-34`: 탭 nth(1)이 처음 선택됨, 마지막 탭 클릭 후 `aria-selected="true"`, 패널이 `toBeInViewport()`.
- `offline.spec.ts:33`: 즐겨찾기 탭 클릭 후 홈 헤더仍_visible (회귀 체크).
- `start.spec.ts:36-69`: "내 위치로 찾기" 버튼, `role="status"` 메시지, URL 변경(`/mapo`), `stored(page, "pv.district")`.

## Risks / Tradeoffs / Open Questions

- **`useTransition` vs `loading.tsx`**: spec에서 둘 다 제시됨. `useTransition`은 클라이언트 컴포넌트 내에서 처리 가능하므로 우선 적용하고, 페이지 전체 스켈레톤이 필요하면 `app/[gu]/loading.tsx`를 추가한다.
- **`onScrollEnd` 미지원 구형 WebView**: 목표 위치 도달 여부로 폴백. 리뷰 문서에 이미 반영됨.
- **스피너 색상 토큰**: `globals.css`에 기존 토큰(`--accent` 등)이 있는지 확인 필요. 없으면 신규 토큰 추가.
- **Playwright 390px 뷰포트**: 리뷰 문서의 재현 측정과 동일한 조건으로 검증.

## 이 문서를 쓰면서 발견한 오류

없음. spec의 모든 Acceptance Criteria가 계획에 반영됨. 파일 경로, 명령어, 앵커 모두 실제 코드와 대조 검증됨.
