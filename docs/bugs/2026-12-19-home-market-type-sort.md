# 홈 검색에 시장 유형 탭·정렬이 보이던 버그 (2026-12-19)

## 증상
- 홈(`/[gu]`) 검색창 아래에 시장 유형 탭(전체/전통시장/대형마트)과 정렬 셀렉트(관련도순, 가격·변동률 낮은/높은순)가 보였다.
- 두 컨트롤 모두 실제로는 동작하지 않았다. 시장 필터 코드는 주석 처리돼 있었고, 정렬은 가격·변동률 데이터 없이 "낮은순"을 고르면 결과 순서만 뒤집었다.

## 기대 동작
- 홈에는 품목 검색창만 있다(docs/feature-proposals.md 3-4, docs/web-plan.md 1-2 홈 구성).
- 시장 유형 탭은 품목군 상세(`/[gu]/[group]`)와 구별 가격(`/items/[itemId]/districts`)에만 있다.

## 영향
- 2026-12-12부터 master·develop 모두. 2026-12-16 운영 배포(PR #62)에 포함됐다.
- Android 1.0.2(비공개 테스트)는 배포된 웹(`price-view.vercel.app`)을 불러오므로 테스터 화면에도 보였다.
- 데이터·DB 영향 없음. 화면 표시만의 문제.

## 원인
- 커밋 `ae571e0`(2026-12-12, FSD 2단계 `features/price-search` 구현)에서 기존 `ItemSearch`를 `PriceSearchSection`으로 옮기면서, 계획 문서(docs/plans/2026-12-12_143000-fsd-gradual-adoption.md T2.3)에 있던 `PriceSearchFilters`(시장 유형 탭 + 정렬 셀렉트)를 함께 만들어 홈에 붙였다.
- 홈 화면 스펙과 대조하지 않았고, 홈 E2E는 분류 탭만 확인해서 새 컨트롤이 붙은 걸 잡지 못했다.
- 이후 `f6054d0`(2026-12-13, 표준 FSD 정리)에서 파일이 `src/pages/home/ui/PriceSearchFilters.tsx`로 옮겨졌다.

## 수정
- `PriceSearchFilters` 삭제, `PriceSearchSection`은 `PriceSearchInput`만 렌더.
- `usePriceSearch`에서 필터·정렬 상태 제거. 검색 결과는 이전 `ItemSearch`와 같다(카탈로그 순서, 최대 8개).
- develop: PR #64 (`fix/home-hide-market-sort`)
- master 핫픽스: PR #65 (`hotfix/home-hide-market-sort`, master 기준에 수정 커밋만 cherry-pick). 웹만 바뀌어 Android 버전 코드는 그대로.

## 재발 방지
- 리팩토링으로 화면 구성 요소를 새로 붙일 때는 해당 화면 스펙(docs/web-plan.md 1-2)과 대조한다.
- 필요하면 홈 E2E에 "홈에는 시장 유형 tablist가 없다" 확인을 추가한다(이번 수정에는 넣지 않음).
