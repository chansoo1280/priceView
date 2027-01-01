# 개발 후원 링크

- 설정 하단에 `개발 후원`을 한 항목으로 제공합니다. 한국어·영어·일본어 번역, 링크 목적지 표기 및 키보드 포커스, 44px 이상 터치 영역을 제공합니다.
- HTTPS 고정 목적지: https://github.com/sponsors/chansoo1280 (개인 공개 프로필). 웹은 `target="_blank"`, `rel="noopener noreferrer"`로 새 탭을 열고, Android는 사용자 클릭으로 기존 Native WebView URL 경계에서 시스템의 외부 앱으로 전달합니다. URL에 계정/지역/기기 정보, 추적 값, 사용자 데이터가 붙지 않습니다. 앱에서 결제·로그인·후원 여부 확인을 처리하지 않습니다.
- 후원은 개인 계정의 자발적 무대가성 후원으로만 안내합니다. 기능 잠금 해제, 광고 제거, 배지, 콘텐츠, 우선 지원, 기타 유료 혜택을 제공하지 않습니다.
- Google Play 공식 Payments FAQ: 100% 창작자 수령 및 디지털 혜택이 없는 팁/기여는 peer-to-peer 결제로 분류되어 Play Billing이 필요하지 않습니다. [정책](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en). GitHub는 개인 후원 계정 수수료 0%, 조직 계정 최대 6%이므로 개인 후원 안내를 명시합니다. [GitHub Sponsors 수수료](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors). 실제 프로필이 조직 후원을 제공할 수 있어 앱 내 직접 링크가 모든 경우 정책 예외에 해당한다고 단정할 수 없습니다. Google Play 출시 전 개인 계정만 후원받는 경로 및 정책 허용을 확인하고, 불명확하면 Android 출시에도 링크를 숨깁니다.
- Apple [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) 3.2.1(vii)는 완전히 선택적이고 100% 수령하는 개인 간 선물을 허용하지만 개발자 직접 외부 후원 및 조직 결제를 일괄 보장하지 않습니다. iOS 및 알 수 없는 네이티브에서는 SSR·hydration·사용자 화면 모두 링크를 비노출합니다. iOS 앱은 현재 개발 전용이며 향후 심사 및 조건 확인 후 별도 검토합니다.
- 공개 테스트/운영 웹에 실제 배포하지 않습니다. GitHub PR 검증 전용이며 출시/승격·운영 배포는 별도 승인이 필요합니다.
- 테스트: KO/EN/JA 실제 웹 설정 경로에서 새 탭·정확한 URL·no-referrer/no-opener, 320/390/1280px, Android 대상 분기 및 native 외부 Intent 이탈/복귀, iOS 비노출을 검사합니다. 결제 페이지 상호작용은 테스트 범위에 포함하지 않습니다.
