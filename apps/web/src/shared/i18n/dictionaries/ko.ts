/**
 * Korean screen text: the reference dictionary (docs/specs/007-english-support FR-05).
 * Every other language must have the same keys (`Dictionary` type). Sentences with numbers or
 * names are functions. Item, group, district and market names are not here: they come from
 * the data (@priceview/shared, item_groups, items).
 */
export const ko = {
  meta: {
    appName: "알고싶은 물가",
    description: "우리 동네 생필품 물가를 간단히 확인해요. 서울시 생필품 가격 정보 기준.",
    homeTitle: (district: string) => `${district} 물가`,
    groupTitle: (district: string, group: string) => `${district} ${group} 가격`,
    itemDistrictsTitle: (item: string) => `${item} 구별 가격`,
    intro: "앱 소개",
  },
  common: {
    back: "뒤로",
    backHome: "홈으로",
    settings: "설정",
    ok: "확인",
    noSurvey: "조사 없음",
    noCompare: "비교 없음",
    loading: "로딩 중",
    myDistrict: "우리 동네",
    other: "기타",
  },
  price: {
    /** "1,200원": the number is already formatted. */
    won: (amount: string) => `${amount}원`,
    usualFlat: "평소와 비슷",
    usual: (pct: number, cheaper: boolean) => `평소보다 ${pct}% ${cheaper ? "저렴" : "비쌈"}`,
    /** Home movers: "8% 저렴". */
    moverPct: (pct: number, cheaper: boolean) => `${pct}% ${cheaper ? "저렴" : "비쌈"}`,
    yoy: (pct: string) => `작년보다 ${pct}`,
    basis: (weeks: number, from: string, to: string) => `최근 ${weeks}주(${from}~${to}) 평균`,
  },
  intro: {
    srTitle: "알고싶은 물가 소개",
    skip: "건너뛰기",
    prev: "이전",
    next: "다음",
    start: "시작",
    cards: [
      {
        title: "서울 생필품 물가를 한눈에",
        summary: "우리 동네 장바구니 물가, 가입 없이 바로",
        body: [
          "서울 열린데이터광장이 공개하는 가격 자료로 서울 전체와 25개 자치구의 생필품 가격을 보여 드려요.",
          "매주 수요일, 최신 가격으로 업데이트돼요.",
        ],
      },
      {
        title: "지금 살 때인지 알려 드려요",
        summary: "평소보다 싼 품목, 비싼 품목",
        body: [
          "최근 4주 가격을 평소 가격과 비교해서 지금 싼 품목과 비싼 품목을 골라 드려요.",
          "전통시장과 대형마트 가격을 나눠 보고, 최근 12개월 흐름과 구별 가격도 비교할 수 있어요.",
        ],
      },
      {
        title: "우리 동네부터 볼까요?",
        summary: "내 위치로 동네를 찾아요",
        body: [
          "\u201c내 위치로 찾기\u201d를 누르면 지금 있는 구를 찾아 그 동네 물가를 먼저 보여 드려요.",
          "위치는 버튼을 누를 때만 확인하고, 기기 안에서 구를 찾는 데만 써요. 서버로 보내거나 저장하지 않아요.",
        ],
      },
    ],
  },
  district: {
    locate: "내 위치로 찾기",
    locating: "위치 찾는 중…",
    locatingStatus: "내 위치를 찾는 중이에요…",
    orPick: "또는 직접 고르기",
    pick: "직접 고르기",
    changeLater: "고른 동네는 홈에서 언제든 바꿀 수 있어요.",
    select: "동네 선택",
    locateButton: "내 위치로 동네 찾기",
    locatingShort: "위치 찾는 중",
    alreadyHere: (district: string) => `지금 보고 있는 ${district}가 내 위치예요.`,
    errors: {
      denied: "위치 권한이 없어요. 동네를 직접 골라 주세요.",
      unavailable: "위치를 찾지 못했어요. 동네를 직접 골라 주세요.",
      outside: "서울 안에서만 자동으로 고를 수 있어요.",
      error: "위치로 동네를 찾지 못했어요. 직접 골라 주세요.",
    },
  },
  language: {
    /** Both languages on purpose, so someone in the wrong language can still find it (FR-03). */
    label: "언어 / Language",
  },
  home: {
    title: "우리 동네 물가",
    sinceLast: (weeks: number) => `직전 ${weeks}주 대비`,
    upLabel: "오른 품목",
    downLabel: "내린 품목",
    count: (n: number) => `${n}개`,
    cheapNow: "지금 싼 품목 · 평소 대비",
    priceyNow: "지금 비싼 품목 · 평소 대비",
    cpi: "서울 소비자물가 전년 동월 대비",
    categories: "품목 분류",
    favorites: "즐겨찾기",
    favoritesEmpty: "품목 화면에서 ☆를 누르면 여기에 모여요.",
    searchPlaceholder: "품목 검색 (예: 깻잎, 고등어)",
    searchLabel: "품목 검색",
    searchEmpty: "찾는 품목이 없어요",
  },
  group: {
    favoriteAdd: "즐겨찾기에 추가",
    favoriteRemove: "즐겨찾기에서 빼기",
    marketTypes: "시장 유형",
    chartNote: (seoulLine: boolean, partial: boolean) =>
      `최근 12개월 월평균${seoulLine ? " · 연한 선은 서울 전체" : ""}${partial ? " · 이번 달은 집계 중" : ""} · 누르면 값 표시`,
    seoulAverage: (price: string) => `서울 전체 ${price}`,
    byDistrict: "구별 가격 보기 ›",
  },
  itemDistricts: {
    sortNote: "낮은 가격 순",
  },
  settings: {
    title: "설정",
    guide: "사용자 가이드",
    intro: "앱 소개 보기",
    appInfo: "앱 정보",
    dataInfo: "데이터 출처 및 정보",
    dataSource: "데이터 출처",
    dataSourceName: ["서울 열린데이터광장", "생필품 농수축산물 가격 정보"],
    cpi: "소비자물가지수",
    cpiSourceName: ["국가통계포털(KOSIS)", "시도별 소비자물가지수"],
    boundaries: "자치구 경계",
    boundariesNote: "(통계청 2013, Apache-2.0)",
    icons: "품목 아이콘",
    updateCycle: "갱신 주기",
    everyWednesday: "매주 수요일",
    credits: "도움을 주신 사람들",
    creditRoles: { dev: "개발", design: "디자인" },
    aiSection: "AI 비서",
    policies: "약관 및 정책",
    privacy: "개인정보처리방침",
    review: "리뷰 남기기",
    contact: "문의",
    question: "문의하기",
    bug: "버그 제보",
    contactNote: "GitHub 이슈로 접수합니다. 글은 누구나 볼 수 있으므로 개인정보는 기재하지 마십시오.",
    currentVersion: "현재 앱 버전",
    latestVersion: "최신 앱 버전",
    unknown: "확인 불가",
    checkUpdate: "업데이트 확인",
  },
  ai: {
    title: "AI 비서 연결하기",
    desc: "아래 내용을 복사해 AI 비서와의 대화에 붙여 넣고 궁금한 것을 물어보면, AI 비서가 이 앱의 데이터를 조회해 답해요.",
    /** The prompt itself stays Korean in every language (spec 007 1.2). */
    koreanOnly: "",
    promptLabel: "AI 비서 프롬프트",
    copy: "프롬프트 복사",
    copied: "복사했어요",
    copyFailed: "복사 실패",
    copiedStatus: "프롬프트를 복사했어요.",
    copyFailedStatus: "복사할 수 없어요. 위 내용을 길게 눌러 직접 복사해 주세요.",
  },
  update: {
    unavailable: "업데이트를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.",
    downloading: "업데이트 다운로드 중이에요.",
    upToDate: "최신 버전이에요.",
    noneOffered: "현재 제공되는 업데이트가 없어요.",
    playUnavailable: "이 기기에서 Google Play 업데이트를 사용할 수 없어요. 나중에 다시 확인해 주세요.",
    failed: "업데이트를 완료하지 못했어요. 다시 시도해 주세요.",
    readyTitle: "다운로드가 끝났어요",
    requiredTitle: "앱 업데이트가 필요해요",
    optionalTitle: "새 버전이 있어요",
    requiredBody: "현재 버전은 더 이상 지원되지 않아요. 계속하려면 업데이트해 주세요.",
    readyBody: "설치하려면 앱을 다시 시작해 주세요.",
    latest: (version: string) => `최신 버전 ${version}`,
    restartInstall: "다시 시작하여 설치",
    update: "업데이트",
    checkAgain: "다시 확인",
    exit: "앱 종료",
    later: "나중에",
  },
  native: {
    pressAgainToExit: "한 번 더 누르면 종료됩니다",
    offline: "인터넷 연결이 끊겼어요",
  },
};

/** Shape every language dictionary must have. */
export type Dictionary = typeof ko;
