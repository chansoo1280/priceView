# 내 위치로 찾기 정확도 개선 Specification

> 상태: **확정 — 정확한 위치 권한 추가 승인됨** · 2026-12-20 · develop 기준
> 관련 문서: [웹 E2E 계획](../../android-e2e-plan.md) 1-1·결정 B · [Android E2E 계획](../../android-native-e2e-plan.md) 3-2 · [웹 계획](../../web-plan.md) 구 경계

> 2026-12-31: Android 권한 요구사항과 별도로 iOS 위치 권한 및 검증 범위는 [스펙 009](../009-ios-development/specification.md#2-기능-요구사항)을 따른다. 좌표 기기 내부 처리 원칙은 공통이다.

## 1. 목표와 범위

"내 위치로 찾기"(시작 화면, 홈의 위치 버튼)가 실제로 있는 구 대신 이웃 구를 고르는 일을 줄인다. 앱을 쓰다가 위치가 조금씩 틀린다는 사용자 보고(2026-12-20)에서 시작했다.

위치는 지금처럼 기기 안에서만 쓰고 서버로 보내지 않는다. 위치 기록, 백그라운드 위치, 지도 표시는 범위 밖이다.

### 1.1 결정 변경 (2026-12-20)

| 결정 | 이전 | 바뀐 기준 |
|---|---|---|
| B 위치 권한 | 대략적 위치(`COARSE`)만 요청 (2026-12-03, 권한 창과 Play 심사를 단순하게) | 정확한 위치(`FINE`)와 대략적 위치를 함께 요청. 사용자가 권한 창에서 "대략적 위치"를 골라도 계속 동작 |

권한 창이 바뀐다. Android 12 이상에서는 "정확한 위치 / 대략적 위치" 선택지가 생기고, Android 11 이하에서는 정확한 위치 권한을 묻는다.

## 2. 원인 (2026-12-20 코드 확인)

| 원인 | 근거 | 영향 |
|---|---|---|
| 대략적 위치만 사용 | `AndroidManifest.xml`에 `ACCESS_COARSE_LOCATION`만 선언, `location.ts`가 `coarseLocation`만 요청, `enableHighAccuracy: false` | Android는 대략적 위치를 일부러 최대 약 2km까지 흐린다. 구 하나가 수 km라 경계 근처에서 이웃 구가 나온다 (Android E2E에서도 마포구 좌표가 서대문구로 나온 적 있음) |
| 오래된 위치 재사용 | `maximumAge: 10분` (웹·앱 모두) | 10분 안에 이동했으면 이전 위치의 구가 나온다 |
| 거칠게 줄인 구 경계 | `public/geo/seoul-districts.json`이 원본을 5%로 줄인 파일(1,374점) | 서울시청 좌표가 중구가 아니라 종로구로 나온다 |

## 3. 요구사항

**FR-01 권한.** 앱 매니페스트에 `ACCESS_COARSE_LOCATION`과 `ACCESS_FINE_LOCATION`을 함께 선언한다(Android 12 이상은 둘을 함께 요청해야 정확한 위치를 줄 수 있다). GPS가 없는 기기도 설치할 수 있게 `android.hardware.location.gps`는 `required="false"`로 둔다. 웹은 Geolocation 플러그인에 `location`과 `coarseLocation`을 함께 요청하고, `coarseLocation`이 허용이면 진행한다. 사용자가 대략적 위치만 허용하면 지금처럼 흐린 위치로 판별한다(코드로 정확도를 올릴 수 없음).

**FR-02 정확도와 재사용 시간.** 위치는 `enableHighAccuracy: true`, `maximumAge: 1분`, `timeout: 8초`로 받는다. 시간 초과나 위치 없음으로 실패하면 한 번만 `enableHighAccuracy: false`(같은 `maximumAge`·`timeout`)로 다시 받는다. 실내처럼 GPS가 늦는 곳에서도 와이파이·기지국 위치로 끝나게 하려는 것이다. 권한 거부는 다시 시도하지 않는다. 브라우저 경로(`navigator.geolocation`)도 같은 규칙을 따른다. 가장 오래 기다리는 경우는 약 16초다.

**FR-03 구버전 앱 호환.** 웹은 원격으로 배포되므로 매니페스트에 `COARSE`만 있는 구버전 앱(1.0.2 이하)도 새 웹을 쓴다. 이때도 깨지지 않아야 한다.
- 선언되지 않은 `FINE` 요청은 Android가 창 없이 거부하고 `COARSE`만 묻는다. `coarseLocation` 허용으로 진행한다.
- 플러그인은 `FINE`이 선언되지 않으면 `coarseLocation`으로 위치를 받는다. 높은 정확도 요청이 실패해도 FR-02의 두 번째 시도로 끝난다.
- 정확도 개선은 새 앱 버전을 설치해야 적용된다. 재사용 시간 단축과 구 경계 개선은 웹 배포만으로 모든 앱에 적용된다.

**FR-04 구 경계.** southkorea/seoul-maps의 원본 `kostat/2013/json/seoul_municipalities_geo.json`(통계청 2013, Apache-2.0, 25,222점)을 이웃 구와 맞닿은 경계를 함께 줄이는 방식(위상 보존)으로 10m 단순화해 `public/geo/seoul-districts.json`을 다시 만든다. 속성은 `name`만 남기고 좌표는 소수 5자리(약 1m)로 둔다.

```
npx mapshaper seoul_municipalities_geo.json -simplify interval=10 keep-shapes -filter-fields name \
  -o seoul-districts.json format=geojson precision=0.00001
```

크기는 31KB → 약 150KB(gzip 약 7KB → 약 35KB). 버튼을 누를 때만 내려받으므로 첫 화면에는 영향이 없다.

| 단순화 | 경계 근처(150m 안) 무작위 1,500점 중 원본과 다른 구 | 어느 구에도 안 들어감 |
|---|---|---|
| 지금 파일(5%) | 89 | 9 |
| 10m (채택) | 7 | 2 |
| 20m | 14 | 4 |

## 4. 테스트

- 단위 테스트(`location.test.ts`): 새 경계 파일로 서울시청 → 중구, 광화문 → 종로구, 홍대입구역 → 마포구, 부산 → 없음
- 웹 E2E(`start.spec.ts`): 바뀐 것 없음. 높은 정확도로 요청해도 Playwright의 `setGeolocation` 값이 그대로 돌아온다
- Android E2E
  - N-10: 매니페스트에 `COARSE`와 `FINE`이 모두 있음
  - N-11: 권한 창에 정확한/대략적 위치 선택지가 있음 → 허용 → 마포구 홈
  - N-16, N-14(`location-off.yaml`): 권한 초기화 때 `FINE`도 허용
  - N-15 메모: 재사용 시간이 1분으로 줄었지만 웹 E2E가 맡는 것은 그대로

## 5. 실기기에서 확인할 것

- 새 앱 빌드: 권한 창에 정확한/대략적 위치 선택지가 나오고, 정확한 위치로 허용하면 경계 근처에서도 맞는 구가 나오는지
- 새 앱 빌드에서 대략적 위치만 허용해도 구를 찾는지
- 실내(GPS가 잘 안 잡히는 곳)에서 너무 오래 기다리지 않고 구를 찾는지
- 지금 설치된 구버전 앱(1.0.2)에 새 웹이 배포된 뒤에도 내 위치로 찾기가 지금처럼 동작하는지
- Play Console: 앱 권한 목록에 정확한 위치가 추가된다. 위치는 기기 안에서만 쓰므로 데이터 보안 양식의 "수집 안 함"은 그대로 둘 수 있는지 출시 전에 확인

## 6. 출시 영향

- 매니페스트 변경은 새 앱 빌드에만 들어간다. develop의 앱 버전은 1.0.3(코드 4)이다. 코드 4를 이미 Play에 올렸다면 버전 코드를 하나 더 올려야 한다.
- 웹 변경은 develop → master 머지 후 Vercel 배포로 모든 사용자에게 바로 적용된다.
