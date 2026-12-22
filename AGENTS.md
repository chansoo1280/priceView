# priceView 작업 규칙

- 패키지 관리는 pnpm만 쓴다. `npm install`, `npm run dev`는 동작하지 않는다.
- 개발 서버: `pnpm --filter @priceview/web dev`
- 작업 브랜치는 `develop`에서 만들고 PR도 `develop`으로 보낸다. `master`는 배포용이다.
- 웹 코드는 `docs/architecture/fsd-layers.md`의 계층 규칙을 따른다.
- 가격 판단 숫자는 `apps/web/src/entities/price/config/rules.ts`에 둔다. 순수 계산은 테스트와 함께 둔다.
- DB 스키마를 바꾸기 전에 `README.md`의 "데이터베이스 준비 및 수집"을 읽는다. 컬럼·테이블 삭제나 이름 변경은 새 코드를 배포한 뒤 다음 PR에서 한다.
- PR 전에 `pnpm typecheck`, `pnpm test`, `pnpm --filter @priceview/web lint:fsd`를 통과시킨다.
- `.env`, API 키, DB 연결 문자열은 커밋하지 않는다.
