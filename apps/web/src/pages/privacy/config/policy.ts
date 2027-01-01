import type { Lang } from "@/shared/i18n";

export const POLICY_IDENTITY = {
  app: "알고싶은 서울물가",
  packageName: "io.github.chansoo1280.priceview",
  developer: "chansoo Kim",
  contact: "chansoo1280@gmail.com",
  developerProfile: "https://play.google.com/store/apps/developer?id=chansoo+Kim",
  privacyUrl: "https://price-view.vercel.app/privacy",
} as const;

export const PROVIDER_LINKS = {
  vercel: "https://vercel.com/legal/privacy-notice",
  google: "https://policies.google.com/privacy",
  apple: "https://www.apple.com/legal/privacy/",
  github: "https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement",
  jsdelivr: "https://www.jsdelivr.com/terms/privacy-policy",
} as const;

type Provider = keyof typeof PROVIDER_LINKS;
type Section = { heading: string; paragraphs: readonly string[]; links?: readonly { provider: Provider; label: string }[] };
type Policy = {
  title: string; effective: string; revised: string; translation?: string;
  appLabel: string; packageLabel: string; developerLabel: string; contactLabel: string;
  localName: string; intro: string; sections: readonly Section[];
  contactHeading: string; contactText: string; githubLabel: string; changesHeading: string; changes: string;
};

/** Korean is authoritative; all versions have the same identity, coverage and section order. */
export const PRIVACY_POLICY = {
  ko: {
    title: "개인정보처리방침", effective: "시행일: 2026년 12월 3일", revised: "최종 개정일: 2027년 1월 1일",
    appLabel: "앱 이름", packageLabel: "Android 패키지", developerLabel: "개발자 (Google Play)", contactLabel: "개인정보 문의",
    localName: "알고싶은 서울물가",
    intro: "본 방침은 알고싶은 서울물가 앱과 웹 서비스 및 공개 테스트에 적용됩니다. 서울시의 공개 생필품 가격을 조회하는 서비스이며, 회원 가입이나 로그인은 필요하지 않습니다. 개발자 chansoo Kim은 다음과 같이 정보를 처리합니다.",
    sections: [
      { heading: "1. 접근하는 정보와 이용 목적", paragraphs: [
        "앱은 계정 등록을 받지 않으며, 일반 이용 시 이름·이메일·전화번호·결제정보를 입력받지 않습니다. 광고 SDK, 이용자 행동 분석 SDK 또는 광고용 추적 쿠키를 앱에 설치하지 않습니다.",
        "앱과 웹은 가격 자료를 표시하고 사용자가 선택한 자치구·품목을 조회하기 위해 인터넷에 접속합니다. 가격 조회에 필요한 정보 및 접속 기록은 아래와 같이 처리됩니다.",
      ] },
      { heading: "2. 위치 정보", paragraphs: [
        "‘내 위치로 찾기’를 누른 경우에만 기기의 위치 권한을 요청하고, 허용한 정확한 또는 대략적인 위도·경도를 사용해 서울의 자치구를 찾습니다. 백그라운드에서 위치를 지속적으로 수집하지 않습니다. 권한을 거부하거나 기기 설정에서 철회해도 서울 전체 또는 자치구를 직접 선택해 가격을 조회할 수 있습니다.",
        "위도·경도는 기기에서 자치구 경계 자료와 비교합니다. 경계 자료를 내려받는 요청에는 좌표가 포함되지 않습니다. 앱 자체는 원본 좌표를 서버로 전송하거나 저장하지 않습니다. 다만 위치로 찾았거나 직접 선택한 자치구는 해당 지역을 표시하기 위한 웹 주소와 조회 요청에 포함됩니다. 이 자치구 정보 및 IP 주소를 통해 대략적인 위치를 추정할 수 있습니다.",
        "기기의 운영체제 또는 브라우저가 위치를 제공하는 방식과 관련 데이터 처리는 해당 서비스 및 기기 설정에 따릅니다.",
      ] },
      { heading: "3. 기기에 보관하는 정보", paragraphs: [
        "선택한 자치구, 즐겨찾기 품목군, 시장 유형(전체·전통시장·대형마트), 화면 언어, 마지막으로 열었던 화면 및 업데이트 안내와 같은 일부 설정을 기기의 웹 저장소에 보관합니다. iOS 개발판의 설정은 기기 내 앱 저장소에도 복사될 수 있습니다.",
        "검색창에 입력하는 검색어와 시장 유형 전환, 즐겨찾기 목록의 관리 자체는 기기 안에서 처리합니다. 앱은 별도의 서버 계정이나 설정 동기화 기능을 운영하지 않습니다. 다만 검색 결과나 즐겨찾기의 품목군을 열거나 지역·언어를 선택하면 해당 화면의 URL(자치구, 품목군·품목 번호, 언어, 비교 대상 자치구 등)이 서버에 요청됩니다.",
        "기기의 OS 백업 또는 브라우저 동기화 설정에 따라 기기 내 설정 데이터가 해당 플랫폼의 백업에 포함될 수 있습니다. 이는 앱 자체의 서버 동기화 기능과는 별개입니다.",
      ] },
      { heading: "4. 서버 접속 정보 및 처리 목적", paragraphs: [
        "서비스를 제공하는 Vercel 호스팅 서버에는 일반적인 네트워크 요청 정보(IP 주소, 요청 시각·주소 및 경로, 브라우저·기기 종류를 나타내는 정보, 응답 상태 등)가 전달되며 운영·보안·장애 대응 등을 위해 기록될 수 있습니다. 요청 경로에는 이용자가 조회한 지역·품목 또는 언어가 포함될 수 있습니다.",
        "서버 앱은 공개 가격 API의 요청 경로·파라미터·응답 상태·오류 정보를 로그로 남길 수 있습니다. 원본 위치 좌표와 검색어 입력 내용, 사용자별 즐겨찾기 목록을 기록하도록 구현하지 않았습니다. 서버의 Neon 데이터베이스는 공개 물가 자료와 이를 서비스하기 위한 운영 데이터를 관리하며, 이용자 계정이나 위치 좌표·설정을 저장하는 용도로 사용하지 않습니다.",
      ] },
      { heading: "5. 제3자 서비스 및 외부 링크", paragraphs: [
        "서비스의 웹 전송 및 처리는 Vercel을 통해 이루어지며, 접속 정보는 서비스 제공 과정에서 Vercel의 정책과 운영 범위에 따라 처리됩니다. 글로벌 인프라를 사용하는 서비스이므로 접속 정보가 다른 국가에서 처리될 수 있습니다. 이용자 데이터를 판매하거나 광고 목적으로 제공하지 않습니다.",
        "Android 위치 기능·앱 업데이트 및 배포에는 Android 및 Google Play 서비스가 관여할 수 있으며, iOS 또는 브라우저의 플랫폼 기능도 해당 제공자의 정책과 설정을 따릅니다. 사용자가 외부 사이트(자료 출처, 스토어, GitHub 문의 등)를 직접 열면 해당 사이트의 정책이 적용됩니다. 공개 API 문서를 열면 문서 표시용 리소스를 jsDelivr에서 불러오므로 해당 서비스에 일반 접속 정보가 전달될 수 있습니다.",
        "적법한 법적 요청 등 법령에 따라 제공이 요구되는 경우 필요한 범위에서만 대응합니다.",
      ], links: [
        { provider: "vercel", label: "Vercel 개인정보 안내" }, { provider: "google", label: "Google 개인정보처리방침" },
        { provider: "apple", label: "Apple 개인정보 보호 정책" }, { provider: "github", label: "GitHub 개인정보 안내" },
        { provider: "jsdelivr", label: "jsDelivr 개인정보처리방침" },
      ] },
      { heading: "6. 보안 조치", paragraphs: [
        "공개 앱과 웹의 서버 연결은 HTTPS를 사용합니다. 원본 위치 좌표는 기기에서 처리하며 사용자 계정 데이터베이스를 운영하지 않습니다. 서버 관리 및 데이터베이스 접속 정보는 이용자 화면에서 제공하지 않습니다. 서비스 제공에 필요한 정보만 처리하며 운영상 필요한 접근을 제한합니다.",
      ] },
      { heading: "7. 보관 및 삭제, 이용자의 선택", paragraphs: [
        "기기 내 설정은 이용자가 삭제할 때까지 보관될 수 있습니다. Android에서는 시스템 설정의 앱 정보에서 저장공간·앱 데이터를 삭제하거나 앱을 삭제할 수 있습니다. 웹에서는 브라우저의 사이트 데이터 삭제 기능을 이용하고, iOS 개발판에서는 앱 삭제로 기기 내 앱 저장소를 지울 수 있습니다. OS 백업이 있다면 해당 백업의 관리·삭제도 이용자가 별도로 할 수 있습니다. 위치 권한은 기기 또는 브라우저 설정에서 언제든 철회할 수 있습니다.",
        "앱은 이용자별 서버 보관용 데이터베이스를 운영하지 않습니다. 서비스 제공 및 장애·보안 대응에 사용되는 호스팅 로그는 호스팅 업체의 보관 설정과 정책에 따라 보관 및 만료됩니다. 현재 Vercel Hobby 요금제의 런타임 로그 조회 가능 기간은 최대 1시간이며, 이는 모든 내부 기록의 실제 삭제 기한을 의미하지 않습니다. 앱 개발자가 호스팅 업체 내부의 모든 기록의 보관기간을 직접 정하거나 삭제할 수 있는 것은 아닙니다.",
        "이메일 문의 시 이용자가 보낸 이메일 주소와 문의 내용은 회신·처리에 필요한 기간 동안 보관하고, 처리 후 불필요한 정보는 삭제합니다. 법령상 보관이 필요한 경우 해당 의무 범위에서 보관할 수 있습니다. GitHub에 직접 작성한 공개 문의는 GitHub의 관리 기능과 정책에 따라 삭제 또는 수정할 수 있습니다.",
        "계정을 만들지 않는 서비스이므로 별도의 앱 계정 삭제 절차는 없습니다. 개인정보 관련 열람·정정·삭제·처리 제한에 관한 문의는 아래 연락처로 요청할 수 있습니다.",
      ] },
    ],
    contactHeading: "8. 개인정보 문의", contactText: "개인정보에 관한 문의 또는 요청은 아래 Google Play에 공개된 개발자 지원 이메일로 연락해 주십시오(링크가 열리지 않으면 주소를 복사해 메일 앱에서 이용하십시오). GitHub 공개 이슈에는 개인 연락처·위치 등 개인정보를 작성하지 마십시오.",
    githubLabel: "GitHub 개발자 프로필", changesHeading: "9. 방침의 변경", changes: "본 방침이 변경되면 이 페이지에 개정일과 함께 변경된 내용을 공개합니다.",
  },
  en: {
    title: "Privacy Policy", effective: "Effective date: December 3, 2026", revised: "Last revised: January 1, 2027",
    translation: "This is a translation of the Korean privacy policy. If the two differ, the Korean version prevails.",
    appLabel: "App name on Google Play", packageLabel: "Android package", developerLabel: "Developer (Google Play)", contactLabel: "Privacy contact",
    localName: "Seoul Prices",
    intro: "This policy covers Seoul Prices (알고싶은 서울물가), its web service and public testing versions. The app displays publicly available Seoul grocery price data and does not require an account or sign-in. The developer, chansoo Kim, handles information as follows.",
    sections: [
      { heading: "1. Information accessed and its purposes", paragraphs: [
        "The app has no account registration, and ordinary use does not ask for your name, email address, phone number or payment details. It does not integrate advertising SDKs, user-behavior analytics SDKs or advertising tracking cookies.",
        "The app and website connect to the internet to display price data for the districts and items you choose. Request data and access logs necessary for these services are handled as described below.",
      ] },
      { heading: "2. Location information", paragraphs: [
        "The app requests location permission only when you tap “Use my location”. If permitted, precise or approximate latitude and longitude are used to identify the Seoul district. The app does not continuously collect background location. You can deny or revoke permission and still browse prices by choosing all of Seoul or a district manually.",
        "Coordinates are compared with district boundaries on your device. The request for boundary data does not include coordinates. The app itself does not transmit raw coordinates to its server or store them. However, the district found using location or chosen manually is included in web addresses and requests used to show that district. Approximate location may be inferred from that district and the IP address.",
        "How your operating system or browser provides location and handles related data depends on the service and your device settings.",
      ] },
      { heading: "3. Information stored on the device", paragraphs: [
        "Your chosen district, favorite item groups, market type (all, traditional markets or supermarkets), display language, last viewed screen and certain settings such as update prompts are retained in the device’s web storage. In the iOS development version, preferences may also be copied to local native app storage.",
        "Typing a search, switching market types and managing your favorites are handled locally. The app has no server account or preference-sync feature. Opening a search result or favorite group, or changing a district or language, requests the corresponding page URL, which can include district, group or item identifiers, language and the district being compared.",
        "Depending on your operating system’s backup or browser sync settings, local preferences may be included in that platform’s backups. This is separate from any app-operated server synchronization.",
      ] },
      { heading: "4. Server requests and access information", paragraphs: [
        "The Vercel hosting service receives ordinary network request information, such as IP address, request time, URL and path, browser or device information, and response status. This may be logged for operation, security and troubleshooting. The requested path can contain the district, items or language being viewed.",
        "The server app may log the public price API’s paths, parameters, response status and errors. It is not implemented to log raw coordinates, typed search text or individual favorite lists. The server’s Neon database holds public price data and service operational data, not user accounts, location coordinates or preferences.",
      ] },
      { heading: "5. Third-party services and external links", paragraphs: [
        "Vercel provides web delivery and processing, and handles request information in accordance with its service policies and operational scope. Its global infrastructure may process information in other countries. We do not sell user data or provide it for advertising purposes.",
        "Android and Google Play services may be involved in location, app distribution and updates; iOS and browser platform features are also governed by their providers’ policies and device settings. External sites that you choose to open, including data sources, stores and GitHub inquiries, apply their own policies. Opening the public API documentation loads resources from jsDelivr, which may receive ordinary connection information.",
        "Where a lawful request or legal obligation requires disclosure, we respond only to the extent necessary.",
      ], links: [
        { provider: "vercel", label: "Vercel Privacy Notice" }, { provider: "google", label: "Google Privacy Policy" },
        { provider: "apple", label: "Apple Privacy Policy" }, { provider: "github", label: "GitHub Privacy Statement" },
        { provider: "jsdelivr", label: "jsDelivr Privacy Policy" },
      ] },
      { heading: "6. Security measures", paragraphs: [
        "The public app and website use HTTPS for server connections. Raw coordinates are processed on the device; we do not operate a user account database. Server administration and database credentials are not exposed in the user interface. We limit processing to service needs and restrict operational access.",
      ] },
      { heading: "7. Retention, deletion and your choices", paragraphs: [
        "Local preferences may remain until you delete them. On Android, clear app storage/data in system settings or uninstall the app. On the web, clear site data in your browser; on the iOS development version, deleting the app clears local app storage. Manage or delete any OS backups separately. You may revoke location permission in device or browser settings at any time.",
        "We do not operate a server database for storing individual user records. Hosting logs used for service operation, troubleshooting and security are retained and expire under the hosting provider’s retention settings and policies. The current Vercel Hobby plan provides up to one hour of runtime log access; this is not a guarantee of when all internal records are deleted. The developer cannot independently determine or delete every record held internally by the hosting provider.",
        "If you contact us by email, your email address and message are retained for the time needed to handle and respond to your request. Unneeded information is deleted after resolution; where legally required, retention may continue to the extent of that obligation. Public GitHub inquiries you post are managed or deleted using GitHub’s features and policies.",
        "Because no user account is created, there is no app account deletion process. You may use the contact below to request access, correction, deletion or restriction of processing of personal information.",
      ] },
    ],
    contactHeading: "8. Privacy contact", contactText: "For privacy questions or requests, contact the developer at the support email listed publicly on Google Play, shown below. If the link does not open, copy the address into your email app. Do not include personal contact details, locations or other private information in public GitHub issues.",
    githubLabel: "GitHub developer profile", changesHeading: "9. Changes to this policy", changes: "Changes will be published on this page together with the revision date.",
  },
  ja: {
    title: "プライバシーポリシー", effective: "施行日：2026年12月3日", revised: "最終改定日：2027年1月1日",
    translation: "これは韓国語のプライバシーポリシーの翻訳です。内容に違いがある場合は韓国語版が優先されます。",
    appLabel: "Google Play のアプリ名", packageLabel: "Android パッケージ", developerLabel: "開発者（Google Play）", contactLabel: "個人情報のお問い合わせ",
    localName: "ソウル物価",
    intro: "本ポリシーはソウル物価（알고싶은 서울물가）、そのウェブサービスおよび公開テスト版に適用されます。ソウル市の公開生活必需品価格データを表示するサービスで、アカウント登録やログインは不要です。開発者 chansoo Kim は以下のとおり情報を取り扱います。",
    sections: [
      { heading: "1. アクセスする情報と利用目的", paragraphs: [
        "本アプリにアカウント登録機能はなく、通常の利用で氏名、メールアドレス、電話番号、決済情報の入力を求めません。広告用 SDK、利用者行動の分析用 SDK、広告追跡用 Cookie を組み込んでいません。",
        "アプリとウェブサービスは、選択した区や品目の価格データを表示するためインターネットに接続します。価格の閲覧に必要なリクエスト情報と接続ログは、以下のとおり処理します。",
      ] },
      { heading: "2. 位置情報", paragraphs: [
        "「現在地から探す」をタップしたときにだけ位置情報の権限を求め、許可された正確な、またはおおよその緯度・経度からソウルの区を判定します。バックグラウンドで継続的に位置情報を収集しません。権限を拒否したり端末設定で取り消したりしても、ソウル全体または区を自分で選んで価格を閲覧できます。",
        "座標は端末内で区の境界データと比較します。境界データの取得リクエストに座標は含まれません。アプリ自体は元の座標をサーバーに送信したり保存したりしません。ただし、現在地から判定した区や手動で選択した区は、その画面を表示するための URL や閲覧リクエストに含まれます。区や IP アドレスからおおよその位置を推測できる場合があります。",
        "端末の OS やブラウザによる位置情報の提供方法および関連データの処理は、各サービスと端末の設定によります。",
      ] },
      { heading: "3. 端末に保存する情報", paragraphs: [
        "選択した区、お気に入りの品目グループ、市場の種類（すべて・伝統市場・大型スーパー）、表示言語、最後に表示した画面、更新案内に関する一部の設定を端末のウェブストレージに保持します。iOS 開発版では端末内アプリストレージにも設定が複製される場合があります。",
        "検索語の入力、市場の種類の切り替え、お気に入り一覧の管理自体は端末内で処理します。アプリ独自のサーバーアカウントや設定同期機能はありません。ただし、検索結果やお気に入りの品目グループを開く場合、区や言語を変更する場合は、区、品目グループ・品目番号、言語、比較対象の区などを含む URL がサーバーにリクエストされます。",
        "OS のバックアップやブラウザの同期設定によって、端末内の設定が各プラットフォームのバックアップに含まれることがあります。これはアプリ独自のサーバー同期機能とは別です。",
      ] },
      { heading: "4. サーバー接続情報と利用目的", paragraphs: [
        "Vercel のホスティングサービスには、IP アドレス、リクエスト日時・URL とパス、ブラウザや端末の種類を示す情報、応答ステータスなどの一般的な通信情報が送られ、運用・セキュリティ・障害対応などのために記録される場合があります。閲覧した区、品目、言語などがリクエストパスに含まれることがあります。",
        "サーバーアプリは公開価格 API のパス、パラメータ、応答ステータス、エラー情報をログに残すことがあります。元の位置座標、入力した検索語、利用者ごとのお気に入り一覧を記録する実装はしていません。Neon データベースは公開価格データとサービス運用データを扱うもので、利用者のアカウント、位置座標、設定の保存には使用しません。",
      ] },
      { heading: "5. 第三者サービスと外部リンク", paragraphs: [
        "ウェブの配信と処理には Vercel を利用し、接続情報は同社のポリシーおよび運用範囲に従って処理されます。グローバルなインフラを利用するため、他の国で処理される場合があります。利用者データの販売や広告目的での提供は行いません。",
        "Android の位置機能、アプリの配信・更新には Android や Google Play のサービスが関与することがあり、iOS やブラウザの機能も各提供者のポリシーと端末設定に従います。データ出典、ストア、GitHub でのお問い合わせなど、利用者が外部サイトを直接開く場合はそのサイトのポリシーが適用されます。公開 API ドキュメントを開く場合、jsDelivr から表示用リソースを取得するため、通常の接続情報が同サービスに送られる場合があります。",
        "適法な要請や法令による開示義務がある場合は、必要な範囲でのみ対応します。",
      ], links: [
        { provider: "vercel", label: "Vercel のプライバシー通知" }, { provider: "google", label: "Google プライバシーポリシー" },
        { provider: "apple", label: "Apple プライバシーポリシー" }, { provider: "github", label: "GitHub プライバシー声明" },
        { provider: "jsdelivr", label: "jsDelivr プライバシーポリシー" },
      ] },
      { heading: "6. 安全管理措置", paragraphs: [
        "公開アプリとウェブのサーバー接続には HTTPS を使用します。元の位置座標は端末で処理し、利用者のアカウントデータベースは運用しません。サーバー管理情報とデータベースの接続情報は利用者画面で公開しません。サービスに必要な情報に処理を限定し、運用上のアクセスを制限します。",
      ] },
      { heading: "7. 保存・削除と利用者の選択", paragraphs: [
        "端末内の設定は利用者が削除するまで保持される場合があります。Android では端末設定のアプリ情報からストレージ・アプリデータを消去するか、アプリを削除してください。ウェブではブラウザのサイトデータを削除し、iOS 開発版ではアプリを削除することで端末内アプリストレージを消去できます。OS バックアップがある場合は別途管理・削除してください。位置権限は端末やブラウザの設定からいつでも取り消せます。",
        "利用者ごとの記録を保存するサーバーデータベースは運用していません。サービス運用、障害・セキュリティ対応に使用するホスティングログは、提供者の保存設定とポリシーに従い保存され、期限が来ると失効します。現在の Vercel Hobby プランでランタイムログを閲覧できる期間は最大1時間ですが、すべての内部記録の削除期限を意味するものではありません。開発者が提供者内部のすべての記録の保存期間を独自に決定したり削除したりできるものではありません。",
        "メールでお問い合わせいただいた場合、送信されたメールアドレスと内容は対応・回答に必要な期間保存し、対応後に不要になった情報を削除します。法令で保存が必要な場合は義務の範囲で保持することがあります。GitHub に直接投稿した公開のお問い合わせは、GitHub の機能・ポリシーに従い管理または削除できます。",
        "アカウントを作成しないサービスのため、アプリのアカウント削除手続きはありません。個人情報の開示、訂正、削除、処理の制限などについては以下の連絡先までお問い合わせください。",
      ] },
    ],
    contactHeading: "8. 個人情報のお問い合わせ", contactText: "個人情報についてのご質問・ご要望は、Google Play に公開されている下記の開発者サポートメールまでお問い合わせください（リンクが開かない場合はアドレスをコピーし、メールアプリでご利用ください）。GitHub の公開 Issue に連絡先や位置情報などの個人情報を記載しないでください。",
    githubLabel: "GitHub 開発者プロフィール", changesHeading: "9. ポリシーの変更", changes: "本ポリシーを変更する場合は、改定日とともにこのページで内容を公開します。",
  },
} as const satisfies Record<Lang, Policy>;
