# 2027-01-01 Google Play 개인정보처리방침 정합성 검토

## 검수 거절 원인 및 정확한 공개 등록정보

거절 메일의 사유는 **앱 또는 개발자 세부정보 일치하지 않음**이다. 기존 master의 /privacy에는 단말 UI의 이전 이름인 "알고싶은 물가"만 있었고 개발자명을 명시하지 않았다. Google Play에서 아래 공개 상세정보를 로그인 없이 한국어·영어·일본어 표시로 직접 열어 HTTP 200 및 실제 제목/개발자 링크/지원 이메일/정책 링크를 확인했다.

| 공개 항목 | 확인값 |
|---|---|
| 앱 이름 (세 언어 공통 Play 표시) | 알고싶은 서울물가 |
| 현지화 화면명 | Seoul Prices / ソウル物価 (웹 화면의 현지화 명칭) |
| 개발자 공개 표시명 | chansoo Kim |
| 패키지 | io.github.chansoo1280.priceview |
| 공개 지원 이메일 | chansoo1280@gmail.com |
| 정책 URL | https://price-view.vercel.app/privacy |

출처: [공식 Google Play 상세 페이지](https://play.google.com/store/apps/details?id=io.github.chansoo1280.priceview&hl=ko). 공개 정보만 사용했다. 기기의 기존 앱 표기명이나 Android/iOS 패키지 및 기능은 변경하지 않는다. 기존 시행일을 유지하고 내용 개정일을 별도로 표시한다.

## 실제 데이터 흐름 및 정책 대응

| 구현 근거 | 처리와 목적 / 정책에 표시할 내용 |
|---|---|
| location.ts, districtAt.ts, AndroidManifest.xml | 정확/대략 좌표 권한을 사용자 위치 버튼으로만 요청. 경계 JSON 요청에 좌표는 없고 기기에서 비교. 원본 좌표 저장·전송 없음. 단, 자치구 slug는 위치 결과 또는 수동 선택에서 유래할 수 있음. OS 위치 서비스의 자체 처리·권한/백업 설정은 별개. |
| DistrictPicker.tsx, AppIntroPage.tsx, StartPage.tsx, lang switch, 상세 URL 및 query | URL에 자치구 / 품목군 / 품목 ID / 언어 / 비교 구 포함. 앱 자체는 로그인하지 않으나 IP와 요청 경로를 통해 대략 위치와 조회 활동을 파악할 수 있음. |
| PriceSearchInput.tsx, priceSearch, storage.ts, useFavorites, useMarketType | 검색어 입력 자체·시장 유형 전환·즐겨찾기 목록은 로컬. 선택한 상세 페이지 이동 요청은 전송됨. 기기 내 저장은 로컬스토리지/세션·마지막 경로·업데이트 안내; iOS 개발판은 제한된 키를 UserDefaults에 복사. Android manifest allowBackup=true인 만큼 운영체제 백업 가능성을 배제하지 않음. |
| apps/web/src/entities/price/api/http.ts, names.ts, Vercel | API 로그는 route/status/parameters/error 등을 기록. Vercel 호스팅은 IP, 요청 시각/URL/path, user agent 등 통신정보를 처리할 수 있음. 앱 서버에서 원시 좌표, 검색어, 즐겨찾기 목록을 따로 송신·저장하는 구현 없음. |
| apps/web/src/shared/api/db.ts, packages/db/src/client.ts | Neon은 공개 가격 조회/운영 데이터 DB. 이용자 계정/개인별 설정을 저장하는 DB가 없음. 공개 테스트는 동일 집계 DB에 제한된 읽기 전용 역할 연결, 관리 POST 차단; 좌표/설정 데이터 흐름은 동일. |
| NativeBridge, UpdateProvider, PlayUpdate.java, 앱 의존성 | 앱은 Play Core 업데이트 확인/OS 위치 등 기능을 사용. 개발자 자체 광고/사용자 행동분석 SDK나 추적 쿠키 구현 없음. 플랫폼의 독립 처리 및 스토어 정책은 별개. |
| settings 외부 링크, API docs route | 이용자 선택 GitHub 공개 이슈/자료 출처/Play Store 외부 이동. API 문서만 표시 리소스를 jsDelivr에서 로드. 별도 지원 이메일 문의에는 이용자가 자발적으로 보낸 연락처/문의 내용이 포함될 수 있음. |

보관: 기기 설정은 삭제 시까지, 서버에 사용자별 계정 DB 없음, 호스팅 로그는 제공자의 요금제 및 보관정책에 따름. Vercel Hobby 런타임 로그 조회 창은 최대 1시간이나 내부 기록의 실삭제 기한으로 단정하지 않는다. 별도 로그 저장/내부 provider 보관 설정은 공개 문서와 코드만으로 확인 불가. 문의 기록은 대응 필요한 기간만 보관하고 처리 완료 후 불필요 자료를 삭제하는 정책으로 정리했으므로 운영자가 이를 실제로 이행해야 한다. 계정 생성 없음으로 계정 삭제 URL 불필요; 기기 데이터 삭제·권한 철회·문의 방법은 명시한다. HTTPS와 데이터 최소 처리, 플랫폼 정책, 적법한 요청 및 사용자 선택 외부 링크를 공개한다. 법률 적합성 및 스토어 승인 보장은 아님.

공식 근거:
- [Google Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311)
- [심사 준비/공개 정책 URL](https://support.google.com/googleplay/android-developer/answer/9859455)
- [Google Play Data safety 안내](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Vercel Runtime Logs](https://vercel.com/docs/logs/runtime), [Privacy Notice](https://vercel.com/legal/privacy-notice)
- [Google Play services 정보](https://support.google.com/android/answer/10546414)

## Play Console Data safety 재확인 (미수정)

2027-01-01 공개 Play 상세정보의 영어 표시에서 **No data collected / No data shared with third parties**를 실제 확인했다. 이는 현재 공개 라벨이며, 개별 양식 답변·심사 대기 중 제출 내용은 접근하지 않았으므로 확인 필요하다.

- [ ] 수집 여부를 다시 점검: 원시 위도·경도의 기기 내 처리 자체는 off-device 수집이 아니지만, 이 앱은 자기 서비스 웹을 WebView에서 로드한다. 공개 데이터 조회용 지역이 위치 기능에서 유래하면 대략 위치로 분류되는지, IP를 이용한 위치/기기 식별 여부, URL 요청 경로에 포함된 조회 활동과 에러/진단 정보를 실제 수집 범위 및 목적에 따라 각 항목에 반영한다. “기기에만 있는 값”과 “URL에서 서버에 전달되는 값”을 혼동하지 말 것.
- [ ] 필수/선택 처리 구분: 원시 위치 권한 선택, 서버 가격 조회는 서비스 기능 수행에 필요한 요청. 대략 위치에서 비롯된 지역의 전송 및 전송된 로그의 실제 보존을 검토하며 로그를 보관하는 경우 일시 처리로 단정하지 않는다.
- [ ] Vercel/Neon/Google Play 서비스·사용자가 직접 여는 링크와 SDK의 범위를 확인. Google Play의 서비스 제공자 처리와 사용자가 직접 요청한 전달의 공유 예외 요건이 충족되는지 검토하되, 단순히 모두 “공유 없음”으로 단정하지 않는다.
- [ ] 암호화 전송 여부(공개 Android/runtime HTTPS 및 SDK 포함), 문의·삭제 가능 여부 및 계정 없음 항목을 확인. 개발자 이메일 문의 및 호스팅 로그 보관/삭제 정책을 실제 운영에 적용. Vercel 내부 보존·로그 드레인 설정 등 접근 가능한 증거 추가 확인.
- [ ] Google Play 데이터 보안 양식과 수정된 실제 Privacy Policy를 일치시킨 뒤 다시 심사 제출. 양식과 제출 자체는 별도 승인 전 변경하지 않음.

## 배포 범위

설정 화면에서 동일 공개 /privacy로 접근한다. Android shell은 원격 웹을 로드하므로 정책 변경만으로는 원칙적으로 새 AAB가 필요하지 않다. 현재 공개 테스트 앱도 별도 테스트 웹 URL을 사용하므로 심사 대상 경로에서 최신 정책 접근을 확인해야 한다. 독립 PR에서 정책·문서·테스트만 변경하며 master/develop 병합 및 Vercel 운영/테스트 새 배포는 별도 승인 전 금지. master에는 모든 push 시 운영 DB migrate 및 smoke가 연결돼 있다. 빠른 운영 수정은 master의 정확한 배포 커밋에 이 정책 관련 파일만 cherry-pick한 독립 hotfix PR을 사용해 기능·DB 마이그레이션을 섞지 않고, 승인 후 Vercel과 운영 smoke 결과를 검증한다. 테스트 웹도 기존 테스트 소스에 정책 파일만 별도 반영/재배포할 필요가 있으며 운영 및 공개 테스트 URL 모두 HTTP 200/정식 앱·개발자·문의 정보와 설정 경로를 확인한다. 운영 DB workflow 자체는 임의로 변경하지 않는다.
