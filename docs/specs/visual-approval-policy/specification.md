# 시각 변경 승인 정책 (제안/검증 단계)

## 목적 및 범위
기존 399개 화면, 57개 사용자 여정, 3개 뷰포트, 동일 synthetic 데이터·시간·폰트·Chromium, threshold 0.04와 maxDiffPixels 0, 영역 마스크 없음, base snapshot만 생성하고 candidate는 갱신 금지라는 비교 조건은 그대로 유지합니다. 기존 Check 및 자동 병합 규칙은 수정하지 않습니다.

## 신뢰된 승인 절차
1. 먼저 이 정책 자체를 일반 PR 검토로 승인하고 보호된 기본 브랜치 및 대상 base에 동일 정책을 설치합니다. 승인 워크플로로 자기 자신을 승인할 수 없습니다.
2. 저장소 소유자가 기본 브랜치의 `Capture trusted visual review`를 직접 실행합니다. PR 번호와 정확한 현재 base/head SHA를 입력합니다. GitHub API로 현재 PR, 양쪽 동일 저장소, base 최신 여부 및 소유자 실행을 확인합니다.
3. 보호된 base의 Playwright 테스트와 fixture만 호스트에서 실행합니다. 후보 코드는 동일 해시의 Docker 이미지에서 앱으로 빌드/실행하며 호스트 경로, Docker 소켓, 토큰·운영 비밀을 전달하지 않습니다. 양쪽 앱은 동일 빌드 설정 및 synthetic fixture를 사용합니다. 후보와 base는 각각 loopback 포트로만 접근합니다. 일반 CI 아티팩트를 승인 근거로 직접 사용하지 않습니다.
4. 399개 예상/실제 PNG의 SHA-256, 완전한 57개 여정 결과, 실제 screenshot assertion의 before/after/diff PNG와 독립 manifest가 일치해야 합니다. 스크린샷 외 assertion, 누락, 추가, 중복, 미확정 해시 차이 하나라도 있으면 승인 불가로 기록합니다. 원본 시각 실패는 그대로 남습니다.
5. 소유자가 기록과 모든 변경 화면을 확인하고, `Verify exact visual approval`를 보호된 기본 브랜치에서 직접 실행하여 정확한 PR/비교 run/attempt/artifact ID 및 reviewDigest를 입력합니다. GitHub의 실행자·실행 ref·workflow path·run/attempt·artifact 저장소/해시를 검증하고, 승인 레코드를 재생성해 입력 digest와 비교합니다. 파일명·경로·압축 크기·중복·심볼릭 링크 검증 후 읽기만 하며 artifact 코드 또는 HTML을 실행하지 않습니다.
6. 수정 전후 SHA와 승인 후 재조회 결과가 같아야 합니다. 변경된 정책·fixture·workflow·의존성/빌드 설정이나 파일 목록이 불완전한 경우도 거부합니다. 소유자 ID, 승인 시각, 정확한 SHA와 pair 해시, artifact 및 승인 run을 90일간 기록합니다.

## 신뢰 경계와 제한
- 일반 PR 작업의 앱 코드와 평가기가 동일 runner 사용자로 실행되면 후보가 파일을 생성할 수 있으므로, 승인 근거는 별도 신뢰된 캡처로 한정합니다. Docker 격리는 호스트 마운트·권한·비밀을 제거하는 경계이며 악성 브라우저/컨테이너 런타임 취약점까지 방지하는 보장은 아닙니다. 격리 검증은 GitHub-hosted runner에서 실제 실행 후 확인해야 합니다.
- 기본 브랜치에 설치되지 않은 테스트 단계에서는 manual workflow를 실행할 수 없습니다. 현재 #126의 검토는 자동 소급 승인하지 않습니다. 새 보호 정책이 설치되면 동일한 최신 base/head에서 다시 캡처하고 모든 실제 diff를 새로 검토해야 합니다.
- 이 PR은 시각 승인 증거를 검증/보존할 뿐입니다. 상태 API 작성, 성공으로 덮기, 보호 규칙 변경, 병합, 배포, baseline 변경을 수행하지 않습니다.
- 향후 별도로 검토할 required check 설계: 보호 브랜치에서 실행된 신뢰 가능한 **정식 결과 게이트**만 사용하며, 정확한 최신 base/head에 대해 일반 CI가 성공한 무변경 경우 또는 유효한 승인 레코드가 있는 경우에 한해 통과합니다. 모든 기능 CI 및 비교/승인 무결성을 별도 확인하고 stale, 누락, 미확정, 취소, 기타 실패를 차단합니다. 기존 raw visual 실패는 기록에 유지합니다. 보호 규칙/auto-merge에 직접 적용하기 전 독립 검토 및 사용자 결정이 필요합니다.

## 보안 검증
정확한 승인, 권한/실행자·workflow/저장소·ref 오인, base/head 변경, artifact 만료/교체, 캡처 경로 누락, 미확정 diff, 예상 외 diff, 차이 PNG 교체, 후보의 trust-boundary 변경, 압축 traversal/심볼릭 링크/중복/크기 제한을 자동 테스트합니다. CI에서 실제 trusted workflow 실행은 보호 브랜치 반영 후 검증해야 하며 본 PR CI 결과로 대체하지 않습니다.

참고: [GitHub 수동 워크플로 실행](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow), [Actions artifacts API](https://docs.github.com/en/rest/actions/artifacts), [워크플로 트리거](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows).
