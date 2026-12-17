# Android 업데이트 운영 절차

## 웹 배포 전

1. 기존 Drizzle 마이그레이션 이력을 확인하고 별도 테스트 DB에서 `pnpm --filter @priceview/db migrate`를 실행한다. DB 연결은 대상 환경의 직접 연결 URL을 사용한다. 테스트 DB에서만 [이력 검증 SQL](../../../packages/db/scripts/check-android-policy.sql)을 실행한다.
2. 운영 DB에 동일 마이그레이션을 승인 후 적용한다. 웹 읽기 계정은 android_policies SELECT, 정책 운영 계정은 SELECT와 INSERT 권한만 사용한다. 각 행이 변경 이력이며 가장 큰 id의 행이 현재 정책이다. 같은 시점의 정책 작업은 한 명이 순서대로 실행한다.
3. Play Console에서 실제 출시된 앱 ID, 버전 이름과 코드를 확인한다. 아래 예시는 코드 3이 최신인 시험 환경용이다. 실제 값으로 대체하고 off 행을 먼저 등록한다. 공유 계정을 쓰면 actor에 개인 식별이 가능한 운영자 계정명을 명시한다.

```sql
INSERT INTO android_policies
  (minimum_version_code, latest_version_code, latest_version_name, mode, reason)
VALUES (1, 3, '1.0.2', 'off', '최초 정책 등록');

SELECT * FROM android_policies ORDER BY id DESC LIMIT 2;
```

테이블이나 초기 행이 없으면 API는 503을 반환한다. 앱의 가격 조회는 유지되고 운영 점검은 실패한다. 정책 변경 시 기존 행을 수정하지 않고 새 행을 추가한다. 이전 버전으로 복구할 때도 동일하다.

## 출시 검증

- 후보 Android 빌드는 1.0.3(4)이다. 이미 같은 코드가 출시됐다면 배포 전에 올린다. 해당 빌드에 처음 연동되는 PlayUpdate는 이전 앱에서 사용할 수 없다. 이전 앱은 업데이트 화면 대신 기존 조회 기능을 유지한다.
- 최소 지원판과 최신 출시판의 정확한 Git 참조를 기록한다. 별도 체크아웃에서 각 앱의 디버그 웹 주소만 후보 웹으로 지정해 홈, 위치 거부 후 지역 선택, 상세, 뒤로가기, 오프라인 복구를 확인한다. 후보 앱과 직전 운영 웹도 같은 순서로 확인한다. 운영 URL 고정 검사는 유지한다.
- Play 내부 테스트에서 같은 앱 ID와 서명으로 업데이트 기능이 있는 낮은 코드의 앱을 먼저 설치하고 더 높은 코드를 제공한다. 시험용 정책을 사용해 Flexible 다운로드 후 재시작, Immediate 취소·복귀·재개, 정책 off 복구를 검증한다. 실제 운영 전체를 시험 대상으로 삼지 않는다.
- master 반영 후 Production smoke가 Vercel 상태와 운영 배포 ID, SHA, 정책과 조회 흐름을 확인한다. GitHub Issues 활성화와 워크플로의 이슈 쓰기 권한이 필요하다. 실패 시 저장소 소유자를 언급한다. 운영 전 수신자를 확인한다.
- 모든 대상에 새 버전 설치가 가능해진 후 recommend를 사용한다. 지원 종료가 필요할 때만 minimum을 올리고 enforce를 적용한다. 오차단 시 직전 정책의 버전을 유지한 off 행을 추가하고 앱에서 다시 확인한다. 웹 회귀는 Vercel에서 직전 정상 배포로 복구한 후 해당 커밋의 운영 주소와 정책을 재검증한다.
