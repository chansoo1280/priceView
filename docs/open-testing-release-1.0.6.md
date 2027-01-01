# 공개 테스트 1.0.6 (Android code 7)

- 이 브랜치(`release/v1.0.6-open-test.1`)는 공개 테스트 배포 전용입니다. develop/master에는 병합하지 않습니다.
- Android: `PRICEVIEW_RELEASE_CHANNEL=open-testing` 설정 후 `pnpm --filter @priceview/android sync`와 Gradle `:app:assembleRelease :app:bundleRelease`를 같은 환경에서 실행합니다. 환경변수 미지정 시 기존 운영 HTTPS origin이 유지됩니다. 릴리스에서 임의 override 및 stale sync는 거부됩니다.
- 고정 테스트 웹: `https://price-view-test.vercel.app`, 별도 무료 Vercel 프로젝트. 기존 운영 주소는 `https://price-view.vercel.app`이며 기존 프로젝트/접근 보호/운영 업데이트 정책은 변경하지 않습니다.
- 운영 데이터의 공개 집계/카탈로그에 한해 전용 SELECT 역할을 사용합니다. 원본 가격·수집 로그·운영 앱 정책 읽기 및 쓰기·DDL 권한은 없습니다. 테스트 웹은 6시간 시간 기반 ISR(다음 요청 시 갱신), 관리 POST는 404, 자체 Android update policy는 off, X-Robots-Tag noindex입니다. DB 비밀번호는 서버의 secret 변수에만 구성하고 Git/앱에 포함하지 않습니다.
- 테스트 AAB는 Play 공개 테스트 트랙 전용이며 운영 트랙으로 승격하지 않습니다. 운영 배포에는 운영 origin과 더 높은 versionCode(최소 8)를 사용하는 새로운 서명 AAB가 필요합니다.
- 사용자 동의 없는 Play Console 업로드/실제 기기 설치/유료 전환은 하지 않습니다.
