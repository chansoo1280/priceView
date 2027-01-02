# 시각 변경 승인 정책 (제안/검증 단계)

## 목적 및 범위
기존 399개 화면, 57개 사용자 여정, 3개 뷰포트, 동일 synthetic 데이터·시간·폰트·Chromium, threshold 0.04와 maxDiffPixels 0, 영역 마스크 없음, base snapshot만 생성하고 candidate는 갱신 금지라는 비교 조건은 그대로 유지합니다. 기존 Check 및 자동 병합 규칙은 수정하지 않습니다.

## 신뢰된 승인 절차
1. 먼저 이 정책 자체를 일반 PR 검토로 승인하고 보호된 기본 브랜치에 정책과 신뢰된 visual harness를 먼저 설치합니다. 대상 앱의 develop/base에 같은 정책을 먼저 병합할 필요가 없습니다. 승인 워크플로로 자기 자신을 승인할 수 없습니다.
2. 저장소 소유자가 기본 브랜치의 `Capture trusted visual review`를 직접 실행합니다. PR 번호와 정확한 현재 base/head SHA를 입력합니다. GitHub API로 현재 PR, 양쪽 동일 저장소, base 최신 여부 및 소유자 실행을 확인합니다.
3. 보호된 기본 브랜치의 정확한 정책 SHA에서 Playwright 테스트·fixture·검증기만 호스트에서 실행합니다. 현재 base/head 앱은 별도 disposable checkout으로 같은 fixture를 주입하고 격리 빌드합니다. 후보의 테스트나 도구는 호스트에서 실행하지 않습니다. 후보 코드는 동일 해시의 Docker 이미지에서 앱으로 빌드/실행하며 호스트 경로, Docker 소켓, 토큰·운영 비밀을 전달하지 않습니다. 양쪽 앱은 동일 빌드 설정 및 synthetic fixture를 사용합니다. 후보와 base는 각각 loopback 포트로만 접근합니다. 일반 CI 아티팩트를 승인 근거로 직접 사용하지 않습니다.
4. 399개 예상/실제 PNG의 SHA-256, 완전한 57개 여정 결과, 실제 screenshot assertion의 before/after/diff PNG와 독립 manifest가 일치해야 합니다. 스크린샷 외 assertion, 누락, 추가, 중복, 미확정 해시 차이 하나라도 있으면 승인 불가로 기록합니다. 원본 시각 실패는 그대로 남습니다.
5. 소유자가 기록과 모든 변경 화면을 확인하고, `Evaluate trusted visual result`를 보호된 기본 브랜치에서 직접 실행하여 정확한 PR/비교 run/attempt/artifact ID 및 reviewDigest를 입력합니다. GitHub의 실행자·실행 ref·workflow path·run/attempt·artifact 저장소/해시를 검증하고, 승인 레코드를 재생성해 입력 digest와 비교합니다. 파일명·경로·압축 크기·중복·심볼릭 링크 검증 후 읽기만 하며 artifact 코드 또는 HTML을 실행하지 않습니다.
6. 수정 전후 SHA와 승인 후 재조회 결과가 같아야 합니다. 변경된 정책·fixture·workflow·의존성/빌드 설정이나 파일 목록이 불완전한 경우도 거부합니다. 소유자 ID, 승인 시각, 정확한 SHA와 pair 해시, artifact 및 승인 run을 90일간 기록합니다.

## 신뢰 경계와 제한
- 일반 PR 작업의 앱 코드와 평가기가 동일 runner 사용자로 실행되면 후보가 파일을 생성할 수 있으므로, 승인 근거는 별도 신뢰된 캡처로 한정합니다. Docker 격리는 호스트 마운트·권한·비밀을 제거하는 경계이며 악성 브라우저/컨테이너 런타임 취약점까지 방지하는 보장은 아닙니다. 격리 검증은 GitHub-hosted runner에서 실제 실행 후 확인해야 합니다.
- 기본 브랜치에 설치되지 않은 테스트 단계에서는 manual workflow를 실행할 수 없습니다. 현재 #126의 검토는 자동 소급 승인하지 않습니다. 새 보호 정책이 설치되면 동일한 최신 base/head에서 다시 캡처하고 모든 실제 diff를 새로 검토해야 합니다.
- 이 PR은 시각 승인 증거를 검증/보존할 뿐입니다. 상태 API 작성, 성공으로 덮기, 보호 규칙 변경, 병합, 배포, baseline 변경을 수행하지 않습니다.
- 향후 별도로 검토할 required check 설계: 보호 브랜치에서 실행된 신뢰 가능한 **정식 결과 게이트**만 사용하며, 정확한 최신 base/head에 대해 일반 CI가 성공한 무변경 경우 또는 유효한 승인 레코드가 있는 경우에 한해 통과합니다. 모든 기능 CI 및 비교/승인 무결성을 별도 확인하고 stale, 누락, 미확정, 취소, 기타 실패를 차단합니다. 기존 raw visual 실패는 기록에 유지합니다. 보호 규칙/auto-merge에 직접 적용하기 전 독립 검토 및 사용자 결정이 필요합니다.

## 보안 검증
정확한 승인, 권한/실행자·workflow/저장소·ref 오인, base/head 변경, artifact 만료/교체, 캡처 경로 누락, 미확정 diff, 예상 외 diff, 차이 PNG 교체, 후보의 trust-boundary 변경, 압축 traversal/심볼릭 링크/중복/크기 제한을 자동 테스트합니다. CI에서 실제 trusted workflow 실행은 보호 브랜치 반영 후 검증해야 하며 본 PR CI 결과로 대체하지 않습니다.

참고: [GitHub 수동 워크플로 실행](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow), [Actions artifacts API](https://docs.github.com/en/rest/actions/artifacts), [워크플로 트리거](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows).

## 후속: 정식 결과 평가 경로 (샌드박스 통합 검증)
- 동일 화면은 raw 비교 성공, 399개 PNG 해시 일치, 57개 여정 완전 성공, 누락/추가/미확정 0일 때만 승인 없이 평가할 수 있습니다. 정상 화면 변경은 원본 raw 실패를 그대로 보존하고 이전의 exact owner approval verifier 전체를 거쳐야 합니다. 다른 오류, stale, 변조, 승인 누락은 모두 실패입니다.
- capture와 verify는 보호 default branch의 수동 실행만 받습니다. `verify` 결과의 `gateDecision`은 아직 읽기 전용 감사 데이터이며, GitHub check status를 변경하지 않습니다. 기존 원본 raw CI와 자동병합/필수 검사 설정은 그대로입니다.
- 실제 공개 레포의 별도 synthetic-only 브랜치 [sandbox run](https://github.com/chansoo1280/priceView/actions/runs/53244103008)에서 399개 무변경 일치, 의도된 1개 차이, raw failure 유지, 정확 합성 승인 및 stale/출처/digest 거부, Docker 격리를 확인했습니다. 실사용자 PR 승인이나 branch rule 변경을 테스트한 것은 아닙니다.
- 정책 최초 설치: 현행 기본 브랜치 master로 올리면 운영 smoke/migration이 시작됩니다. 배포 영향이 없는 별도 브랜치 테스트로 신뢰성 확인 후 독립 리뷰 및 사용자의 **명시적 정식 설치 승인**을 받기 전에는 master/default, 필수검사, 권한을 변경하지 않습니다. 후보 PR 내에서 승인 값을 자체 작성하는 KIYO 방식은 source 신뢰성을 보장하지 못하므로 도입하지 않습니다.
- 차후 정식 활성화 시 `check` 등 기존 필수검사는 계속 유지하고, 보호 default의 verifer 실행에서만 `trusted-visual-review`를 신뢰된 결과로 발행하는 독립 job을 설계합니다. 후보 코드, untrusted artifacts 및 체크 작성 권한을 한 job에 넣지 않습니다. actual run/attempt/workflow/ref/actor, artifact digest, 최신 base/head를 재검증하는 gate를 필수화하고 base 최신성 강제도 별도 승인 받습니다. 이 문서는 ruleset 변경이나 권한 부여 승인이 아닙니다.

### 이 draft 브랜치의 임시 preview 제외
`feat/trusted-visual-policy-bootstrap-20270102`에서 검토 중인 ci-only 변경이 Vercel의 자동 preview에 연결되지 않도록 프로젝트 root와 web root의 `vercel.json`에 **해당 브랜치 이름만** false로 등록했습니다. master/develop, 공개 테스트 웹, 다른 브랜치 및 Vercel 프로젝트 설정은 변경하지 않습니다. 정책 검증이 끝나면 이 임시 브랜치별 설정은 별도 정리합니다.

## master 정책 설치용 별도 PR
현재 운영 master의 앱 코드를 그대로 두고 policy workflow, 승인 평가기, 합성 fixture, trusted visual test harness와 테스트/문서만 추가합니다. master 현재는 일반 raw visual CI가 아직 없으므로 기존 master check + Web E2E의 정상 검증과 독립 리뷰를 따릅니다. 이 PR은 개발 정책(#127)이나 앱 수정(#126)을 병합하지 않습니다.

실제 기본 브랜치 설치 후에는 기본 브랜치의 정확한 SHA를 신뢰 기준으로 사용합니다. protected target base/head 앱만 비교하므로 현재 develop에 정책 파일이 아직 없어도 capture할 수 있습니다. `approval-capture-v2`는 `trustedHarnessRevision`을 capture workflow SHA에 결합합니다. 기존 v1 기록은 이 정책에 자동 승인되지 않습니다. 실제 raw failure의 확인된 모든 diff만 검토하며, 미확정 차이가 하나라도 있으면 거부합니다.

운영 `production-smoke.yml`은 master push에서 항상 `pnpm db:migrate` 실행 후 운영 Vercel/웹 검증을 수행합니다. 이번 PR에는 DB migration, runtime app source, lockfile, production workflow, 운영 환경 변수의 변경이 없습니다. 직전 운영 smoke/migrate는 성공했으나 DB를 직접 조회하지 않았고 새 실행에 연결/권한/배포 실패 가능성은 남습니다. 실제 master 병합과 운영 trigger는 별도 사용자 승인 및 독립 리뷰 후에만 가능합니다. 현재 필수 check/보호 정책 및 자동병합 변경은 없습니다.

## 후속 V3: 동일 안정 프레임 증거
실제 V2 run 53265999030은 전체 399 화면/57 여정 중 10개 confirmed 변경, 6개 해시-only 차이로 차단되었습니다. V2가 `toHaveScreenshot` 이후 별도 `page.screenshot`을 실행하여 서로 다른 물리 프레임을 비교/보존했던 문제를 수정합니다.
- 폰트·이미지·패널 정렬·가로 overflow 사전 검증은 그대로 유지합니다. 두 연속 PNG 버퍼의 byte equality까지 기다리며 5초/최대 20회 경계 내에서 수렴하지 않으면 screenshot 차이가 아닌 기능적 테스트 오류로 실패합니다. 특정 프레임을 선택하지 않습니다.
- 두 번째 동일 버퍼를 **그대로** `toMatchSnapshot`(Playwright 이미지 comparator threshold 0.04, maxDiffPixels 0)으로 비교하고 actual PNG에도 기록합니다. Base만 snapshot 저장, 후보는 갱신하지 않습니다. 모든 399 화면/57 여정·3 뷰포트 및 no masks를 유지합니다.
- Hash-only 화면도 raw before/after 및 정확한 RGBA pixel diff를 보존합니다. 동일 pixel·다른 PNG encoding인지, 실제 pixel 변경인지 구별합니다. 원본을 독립적으로 재디코딩하여 정확 픽셀 차이가 입증되면 threshold 미만이라도 confirmed exact pixel change로 분리하고, 인코딩만 다른 경우에도 별도 exact proof 및 소유자 승인을 요구합니다. 증거가 없거나 안정화 실패한 경우는 승인 불가입니다. 기존 raw 판정은 그대로 유지합니다.
- `approval-capture-v3` provenance marker와 `expect(Buffer).toMatchSnapshot(expected)` 정확 matcher를 검증합니다. V2 실행과 기록은 그대로 보존되며 V3에서 재사용 불가입니다. 보호 규칙, ordinary CI 및 workflow 권한은 변경하지 않습니다.
- PNG decoder는 Next가 이미 lockfile에서 사용하던 Sharp 0.35.6을 검증 개발 의존성으로 명시한 것이며 신규 버전/외부 데이터 접근을 사용하지 않습니다. `fix/visual-single-frame-evidence-20270102`의 exact preview만 제외하고 운영·다른 branch는 건드리지 않습니다. master 정식 병합에는 기존 독립 리뷰/정상 CI와 운영 smoke trigger에 대한 별도 명시 승인 필요합니다.
### V3 진단 결과 (설치 승인이 아님)
[원본·후보 399개 실제 비교 및 동일 원본 재현 증거](https://github.com/chansoo1280/priceView/tree/d7be7a60d8d5f7b21254f682458812a82470f846/docs/reviews/2027-01-02-visual-single-frame-diagnosis): 동일 프레임 로컬 전체 비교에서 원본 57/57 성공, 후보 51 성공/6 screenshot 실패, 총 12 홈 차이와 해시-only 7개를 분리했습니다. 7개는 모두 실제 4–34 pixels, 최대 색상 채널 편차 1–3/255입니다. 동일 원본으로 7개 영향 여정만 재실행하니 7/7 raw PASS였지만 2개 화면(일본어 PC intro2와 모바일390 intro-to-home)은 이전 후보와 PNG 해시까지 동일하게 다시 발생했습니다. 즉 같은 앱도 라운드 경계/그림자 픽셀에 변동이 생길 수 있음을 입증했고, 나머지 5개는 같은 유형의 편차로 추정하나 정확 동일 소스에서 재현되지 않았습니다. 12개 홈 실제 차이와 7개 해시-only 차이는 승인 범위가 다릅니다. 이전 진단 실행은 당시 정책에 따라 차단되었습니다. 본 PR에는 아래 별도 exact pixel 강화안이 구현되어 있으나 자동 승인하지 않으며, 보호 브랜치 설치 및 후속 비교 승인은 별도 검토 대상입니다.
### V3 강화안: 모든 실재 픽셀 및 인코딩 차이에 대한 검토
- 원래 Playwright raw comparison은 threshold .04/maxDiffPixels 0 그대로, 결과 및 report도 그대로 보존합니다. 원본 raw mismatch에 대한 확인된 화면은 기존 검증 방식에 한해 review pair가 됩니다.
- 단 하나라도 해시가 달라진 화면은 원본 PNG bytes를 유지한 채 protected verifier에서 Sharp로 다시 RGBA8 디코딩하여 canonical pixel fingerprint와 크기, 정확 픽셀 수 및 diagnostic diff의 픽셀을 독립 재계산합니다. 설명되지 않은 변화, 재계산 불일치, PNG 누락, 추가·중복·위조 증거, 다른 기능 오류는 반드시 차단합니다. 이 연산은 명시한 0개 baseline tolerance보다 더 강한 **추가** 증명이며 raw threshold를 완화하지 않습니다.
- 실제 픽셀 차이는 raw threshold 통과 여부와 관계없이 `exactPixelChangedStates`에 포함하고, raw assertion 변경은 `rawChangedStates`로 분리합니다. 동일 픽셀·다른 byte encoding도 재계산 증거 요구 및 `encodingOnlyStates`로 분리하여 **소유자의 명시적인 정확 digest 승인 없이는 통과하지 않습니다**. Raw CI 성공이 곧 exact approval 성공이라는 뜻이 아닙니다.
- 승인 레코드 schema 2는 모든 변경된 raw SHA의 합집합에서 각 before/after/diff raw SHA, 독립적으로 재계산한 pixel diagnostics, 확인된 base/head/source workflow/run/attempt 및 artifact digest를 묶습니다. 인간 승인은 `reviewDigest`에 결합되며, 기존 v2 승인이나 새 head/base/source에 자동 승계하지 않습니다. raw 성공이지만 byte가 달랐다면 승인 digest 필수입니다. 완전히 byte-identical인 399/399 화면 및 raw 57/57 성공만 기존 무변경 평가를 사용할 수 있습니다. 기존 PR의 모든 실제 화면 차이를 자동 승인하거나 시각 게이트 status/보호 규칙을 변경하는 것은 금지합니다.
- 검증기는 protected default ref의 lockfile로만 고정된 verifier 의존성을 설치합니다. 후보 checkout이나 artifact 코드를 실행하지 않고, 제한된 디코더로 PNG 원본만 검증합니다. 399 inventory·artifact path/size·safe extraction·owner provenance 및 최신 base/head 등 기존 신뢰 경계는 그대로입니다.
### 독립 브랜치 V4 렌더 경계 후보 (설치 아님)
V3 보호 workflow run 53274034217은 원본 54/57, 3개 연속 byte 안정화 실패로 후보 비교를 시작하지 못했습니다. 진단 branch run 53274856179에서 같은 Ubuntu/Docker/Chromium/font/fixture 및 원본 source로 3여정 100 samples를 수집했습니다. Geometry 변화·running animations·pending network 모두 0, fonts/images 정상. market0 첫 두 PNG의 tab chip 경계 17px Δ1 후 19 frames 동일, 나머지 네 상태 20/20 동일. 지속 실패는 재현하지 못했으므로 원래 세 실패 원인 확정은 아니며, 진단 DOM 관측이 캡처 간 렌더 기회를 추가했다는 차이를 명시합니다.
후보는 매 sample 앞 2개의 실제 requestAnimationFrame 경계를 기다립니다. 모든 렌더 DOM 요소 geometry, scroll, transform, opacity, visibility, 선택 상태, 폰트·이미지·animation·network 준비를 캡처 전후 및 연속 sample 사이에서 확인합니다. 같아 보이는 PNG라도 geometry 불일치/준비 불완전이면 이전 sample과 묶지 않습니다. 기존 5초/20회·연속 byte-identical·동일 Buffer raw compare/399 inventory와 정확 승인 조건은 유지합니다. 실패시 해당 frame/geometry/status 원본 전체를 별도 artifact로 남깁니다. 실제 master 설치 전 기존 공개 repo 별도 branch의 3여정 진단 및 399 전수 비교로 후보 증거를 확인합니다. Sandbox push 증거는 보호 default workflow/정확 사용자 승인 근거로 사용하지 않습니다.
V4 독립 실행 [53275855809](https://github.com/chansoo1280/priceView/actions/runs/53275855809) 실증 완료: 원본 57/57, 후보 52 PASS/5 raw screenshot assertion FAIL, 399/399 완전, 384 byte-identical, stability failure0, missing/extra0. 10 홈 raw 차이 + 5 실제 exact RGBA 차이를 schema2 evidence로 재검증한 sandbox record 15개. 3여정 100프레임 추가 진단 정상. [영구 sandbox 원본/diff 및 진단](https://github.com/chansoo1280/priceView/tree/f9428443909216a5cf848d91558d12b26408b4fa/docs/reviews/2027-01-02-render-boundary-sandbox). Sandbox 결과는 protected approval이 아니라 정책 후보 기능 실증이며, 새 보호 기본 브랜치 설치 및 후속 새 capture를 반드시 거쳐 별도 소유자 승인합니다. 이 별도 PR에는 sandbox/debug workflow, fixture, 실제 앱, DB, 비교 임계치, branch protection/권한/production workflow 변경이 없습니다. 이 정책 PR branch만 Vercel preview 제외. Master 병합은 운영 smoke 및 배포를 일으키므로 일반 CI·독립 리뷰 및 사용자 명시 승인 전까지 진행하지 않습니다.
## V5 결정 (2027-01-02): 모든 관측된 실제 프레임 변형 보존·정확 검토
사용자 승인: 동일 화면의 실제 렌더링 변형을 모두 보존하고 검토합니다. 기존 V4 보호 run 53280868486의 20장 원본은 DOM/readiness/geometry가 모두 동일하지만 A/B 교대(167px/최대 채널49, 일회 C 194px)를 보였습니다. [원본 증거](https://github.com/chansoo1280/priceView/tree/f7aa8c1e9cb9260ff19e224b08fe519588de3a3c/docs/reviews/2027-01-02-persistent-raster-alternation). 두 번 연속 동일 PNG가 존재하지 않는 경우라도 확인 가능한 실제 변형을 비교해야 한다는 제품 검증 방향으로 변경합니다. 무작위 최적 샘플 선택, 화면 제외, 마스크/허용치 완화, baseline 자동 승인, 미확정 데이터를 승인하는 것은 금지합니다.
- **관측 절차:** 기존 geometry/font/image/animation/network 검사와 2 actual rAF, 5초 deadline 유지. PNG 캡처 전 최대 20 readiness-only probes에서 두 연속 ready geometry 일치가 필요합니다. 이후 동일 geometry와 준비 조건에서 정확히 **3개의 고정 순서** PNG를 캡처합니다. 캡처 전후 및 3개의 geometry가 하나라도 다르거나 준비 상태가 false/시간·자료 한도가 초과되면 실제로 얻은 원본/로그를 남기고 실패합니다. 원본 PNG가 서로 다른 것 자체는 포기하거나 고르지 않고 모두 증거에 포함합니다. 가능한 모든 렌더링 결과가 아니라 정해진 3회 **실제로 관측된 모든 변형**입니다. 첫 번째 사전 고정 sample만 기존 Playwright 대표로 사용하며 결과를 본 뒤 바꾸지 않습니다.
- **전체 인벤토리:** 399 상태×기준/후보×3 = 2,394개 순서·readiness·geometry hash·PNG raw SHA. 동일 SHA 원본은 content-address로 저장하되 관측 순서·중복 참조는 유지합니다. 모든 geometry JSON도 exact hash로 저장, 디코더 및 원본 해시 재검증. 첫 PNG SHA는 기존 raw manifest와 하나도 다르면 안 됩니다.
- **전수 비교:** 각 state의 원본 내부 unique variants 조합, 후보 내부 조합, 원본×후보 unique variants 전 교차 관계를 빠짐없이 재계산합니다. 다른 raw PNG SHA 관계마다 원본/후·exact pixel diff PNG SHA, 독립 RGBA8 hash/크기/정확 pixel count 및 관계 종류를 검증합니다(encoding-only도 review 필요). 동일 raw bytes 관계도 수량에 반영합니다. 실제 변화는 전부 사람이 정확히 승인해야 하며 원본의 baseline 내부 변형도 예외가 아닙니다. 기존 representative raw threshold .04/maxDiffPixels0 및 raw 실행 결과는 그대로 보존합니다. 동일 상태에서 양쪽 geometry가 안정적이어야 하며, 기존 모든 57 journey나 399 inventory가 완료되지 않으면 실패합니다.
- **용량/비용 상한:** PNG 및 geometry 각 1MiB, PNG 최대 10M pixels, 원본/geometry content corpus 최대160MiB 및 3,200개 파일, differing cross/internal 관계 최대512개 및 exact diff corpus 최대64MiB, 전체 승인 ZIP 상한256MiB/5000 entries. 상한 초과는 cap marker와 원본 failure evidence를 남기고 승인 불가이며 상태나 변형을 생략하지 않습니다. 보호 artifact의 기록은 원본·manifest 검증 및 정확 ref/actor/run/attempt/artifact digest에 묶습니다. Duplicate/symlink/path traversal/추가/누락/변조 거부.
- **승인 schema3:** 기존 representative schema2 기록은 내부 기존 gate 검증을 위한 보조 자료이며 승인에 재사용하지 않습니다. 새로운 전체 `reviewDigest`는 기존 raw 결과+정확 base/head/source, 관측 순서, 모든 원본/geometry SHA와 exhaustive 관계의 독립 픽셀 증거 digest를 포함합니다. 정확한 소유자 승인 없으면 관측 변형이 있는 모든 결과를 실패 처리합니다(raw 성공이라도 포함). 오직 양쪽 모든 관측이 완전 byte-identical이고 관계0이며 원래 raw 및 기능검증 모두 성공하는 경우만 무변경 판정입니다. 기존 보호 규칙/자동병합/상태 mutation 없음.
- **도입:** 별도 공개 레포 branch의 실제 Ubuntu 독립 전수 실증 및 음성 테스트를 먼저 수행합니다. Sandbox record는 실제 승인 증거가 아니며, master 설치/운영 trigger는 별도 승인 후, exact protected fresh capture 및 실제 소유자 승인으로만 진행합니다.