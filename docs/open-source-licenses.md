# 오픈소스 라이선스 고지 (설정)

- 앱 자체: MIT 유지. 독립 설정 행 `/settings/licenses`, 세 언어, 기존 4개 설정 타일과 출처 표 유지.
- 원문: 실제 배포 정적 파일 `apps/web/public/licenses/{app-assets,web-runtime,android,android-embedded,server-build}.txt`. 라이선스 이름만 표시하지 않고 전문·저작권·NOTICE를 제공한다. 지도와 아이콘을 각각 별도 라이선스로 표시한다.
- 지도: `public/geo/LICENSE.txt`와 기존 JSON `source`(KOSTAT 2013, 10m 단순화 등 수정 고지)를 남긴다.
- Microsoft Fluent Emoji: 기존 `public/icons/groups/LICENSE.txt` 보존, 오프라인 페이지의 인라인 SVG도 동일 저작권·허가를 HTML에 포함한다.
- Android: 원격 웹을 읽으므로 자체 네이티브 앱과 동봉된 오프라인 페이지의 라이선스를 APK에서 직접 읽을 수 있게 한다. `prepare-www.mjs`가 라이선스 전문을 오프라인 화면에 포함하고 파일을 복제하며, release build는 복제 누락/불일치 또는 오프라인 원문 미포함을 거부한다.
- Google SDK는 MIT가 아니라 Play Core SDK 및 Android SDK 별도 조건을 적용한다. 서버의 sharp/libvips LGPL 패키지는 웹뷰/브라우저로 배포하는 앱 코드가 아니다. 서버 바이너리나 컨테이너를 제3자에게 배포하는 경우 LGPL 대응 소스·고지·교체 또는 재결합 의무를 별도 검토한다.

## 유지 관리
1. `pnpm install --frozen-lockfile`.
2. 런타임/전이 의존성 변경 시 `pnpm licenses:generate`. pnpm 고정 lockfile의 전체 workspace production dependency tree (조건부 OS/CPU 및 선택 peer 포함)에서 정확한 버전을 수집하고 설치된 배포 패키지의 LICENSE/NOTICE 원문과 Next.js의 bundled notices를 보존한다. 설치되지 않은 플랫폼 변형의 서버/빌드 라이선스 메타데이터는 공식 npm Registry에서 조회한다. 새 의존성의 배포 범위를 검토하고 GPL/AGPL 등 별도 의무는 기계적으로 통과시키지 않는다.
3. Android Gradle 런타임 변경 시 Android 프로젝트에서 `./gradlew :app:printReleaseLicenseModules --console=plain`의 출력을 파일에 저장하고, 저장소 루트에서 `node scripts/review-native-licenses.mjs <출력파일>`로 실제 Maven/POM(상위 POM 상속 포함) 라이선스를 검토한다. `licenses/native-inventory.json`은 현재 127개 모듈을 기록한다. 새 종류는 자동 승인하지 않는다. `./gradlew :app:printReleaseLicenseArtifacts --console=plain`의 출력 파일로 `node scripts/review-native-artifacts.mjs <출력파일>`을 실행한다. 실제 95개 AAR/JAR 내 LICENSE/NOTICE와 Google SDK의 byte-offset 제3자 라이선스 259개를 원문 보존·33개 중복 제거하고 `android-embedded.txt`에 공개한다. 출시 빌드가 실제 AAR/JAR SHA-256까지 대조하며 새 로컬 JAR은 검토 전 차단한다. 이후 `pnpm licenses:generate`, `pnpm --filter @priceview/android sync`. release build에서 해결된 전체 Maven 그래프와 승인 목록이 정확히 일치해야 한다.
4. `pnpm licenses:check`가 실제 lockfile의 런타임 버전과 고지 목록을 비교하고, `pnpm test`가 전문 및 실제 오프라인 배포 생성물을 검증한다. 배포 전에 release APK/AAB 내 assets/public/licenses와 offline.html을 실제로 확인한다. 배포 웹에는 각 원문이 HTTP 200인지 확인한다.

## 근거
- https://www.apache.org/licenses/LICENSE-2.0
- https://github.com/southkorea/seoul-maps
- https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE
- https://github.com/ionic-team/ion-android-geolocation/blob/main/LICENSE
- https://github.com/ionic-team/ion-android-native-islands/blob/main/LICENSE
- https://developer.android.com/guide/playcore#license
- https://developer.android.com/studio/terms.html
- https://kosis.kr/openapi/community/community_0401List.do (KOSIS 및 작성기관명 필수)
- https://data.seoul.go.kr/dataList/OA-1170/S/1/datasetView.do (생필품 조사자료 이용허락범위 제한 없음)


- https://developers.google.com/android/guides/opensource (Google SDK 내 제3자 고지)
- https://github.com/spdx/license-list-data/tree/main/text (LGPL/GPL 원문; 서버 libvips 조건 설명용)

## 검증 범위

- 2026-12-26 최초 확인: 누락/미구현 RED 4건, Google AAR 고지 RED 1건, 직링크 뒤로 RED 3건. 구현 후 모두 통과.
- 자체 MIT는 그대로 유지한다. 공급자의 내장 제3자 고지에는 GPL/예외 문구가 포함될 수 있고, LGPL 전문 자체도 GPL 조건을 포함한다. 전문에 GPL 문구가 있다는 이유만으로 앱 자체 GPL 배포 의무가 생기는 것은 아니다. 실제 재배포되는 구성요소의 조건을 각각 준수한다.
- Gradle 127개 실제 런타임 모듈과 95개 AAR/JAR 해시·259개 포함 고지(33개 고유 텍스트), Google SDK AAR 6개 188개 offset 전문 확인. `:app:assembleRelease`로 별도 테스트용 미서명 APK 생성 후 `node scripts/check-android-license-artifact.mjs <APK/AAB>`를 실행해 파일과 인라인 전문이 실제 압축물에 일치하는지 확인한다. CI에서도 debug APK에 같은 검사를 실행한다.
- DB가 필요한 전체 Next.js production build는 이 격리 checkout에 DATABASE_URL이 없어 실패했다. DB에 접근하지 않는 별도 포트의 개발 서버로 실제 설정·라이선스 화면 E2E를 검증했다.
