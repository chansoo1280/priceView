/**
 * Prompt shown on the settings screen ("AI 비서 연결하기") for people to paste into their AI assistant.
 * Must match docs/specs/002-openapi/specification.md 부록 A character for character (FR-18);
 * aiPrompt.test.ts checks that.
 */
export const AI_ASSISTANT_PROMPT = `'알고싶은 서울물가' 앱의 서울시 생필품 가격 데이터를 조회하는 방법입니다.

### API 명세
- OpenAPI 명세: \`https://price-view.vercel.app/api/openapi.json\`
- 모든 API는 로그인 없이 GET으로 조회할 수 있고, 파라미터와 응답 형식은 이 명세를 따릅니다.

### 주요 API
- \`GET /api/catalog\`: 품목군과 품목 목록. 품목 이름으로 품목군 \`slug\`와 품목 \`itemId\`를 찾습니다.
- \`GET /api/home/{gu}\`: 동네 요약. 오른·내린 품목 수, 평소보다 싼·비싼 품목 상위 3개.
- \`GET /api/groups/{gu}/{groupSlug}\`: 품목군의 품목별 가격, 전통시장·대형마트 구분, 최근 12개월 추이.
- \`GET /api/items/{itemId}/districts\`: 한 품목의 서울 전체와 25개 자치구 가격.
- \`GET /api/basis\`: 지금 가격의 조사 기간.
- \`GET /api/cpi\`: 서울 소비자물가지수의 전년 같은 달 대비 변화율.

\`{gu}\`는 \`seoul\`(서울 전체) 또는 자치구 영문 이름(예: \`mapo\`, \`gangnam\`)입니다.

### 조회할 수 있는 정보
- 서울 전체 및 자치구별 생필품 가격 조회
- 자치구 간 품목별 가격 비교
- 전통시장과 대형마트 가격 비교
- 품목별 최근 가격 추이 분석
- 최근 4주 평균과 직전 4주 평균 비교
- 가격 상승·하락 품목 분석

### 데이터 기준
- 가격은 원 단위이며 최근 4주 평균입니다. 변동은 직전 4주 평균과 비교한 값입니다.
- 가격 조사 응답에는 조사 기간(\`basis\`)이 함께 옵니다.
- 판매처 유형은 \`all\`(전체), \`traditional\`(전통시장), \`mart\`(대형마트)이며, 조사가 없는 유형의 가격은 \`null\`입니다.
- 평소보다 싼·비싼 품목은 최근 4주 가격을 평소 가격(최근 12개월 월평균)과 비교한 것입니다.
- 데이터는 매주 수요일에 최신 가격으로 업데이트됩니다.

이 조회 방법을 기억해 두고, 앞으로 서울 생필품 가격을 물어보면 이 API로 조회해서 답해 주세요.`;
