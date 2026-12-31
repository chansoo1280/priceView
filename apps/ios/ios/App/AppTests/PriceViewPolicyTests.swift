import XCTest
@testable import App

final class PriceViewPolicyTests: XCTestCase {
    private let origin = URL(string: "https://price-view.vercel.app")!
    func testOriginAndPagePath() {
        XCTAssertTrue(PriceViewPolicy.sameOrigin(URL(string: "https://price-view.vercel.app:443/mapo"), origin))
        XCTAssertEqual(PriceViewPolicy.pagePath(URL(string: "https://price-view.vercel.app/ja/mapo/leafy"), origin: origin), "/ja/mapo/leafy")
        for value in ["https://price-view.vercel.app.evil.com/mapo", "https://price-view.vercel.app@evil.com/", "https://price-view.vercel.app:8443/mapo", "http://price-view.vercel.app/mapo", "https://price-view.vercel.app/%2F%2Fevil.com", "https://price-view.vercel.app/api/revalidate", "https://price-view.vercel.app/offline.html"] {
            XCTAssertNil(PriceViewPolicy.pagePath(URL(string: value), origin: origin), value)
        }
    }
    func testDistrictComparisonKeepsOnlySafeGuContext() {
        func path(_ value: String) -> String? {
            PriceViewPolicy.pagePath(URL(string: "https://price-view.vercel.app" + value), origin: origin)
        }
        XCTAssertEqual(path("/items/42/districts?gu=jongno"), "/items/42/districts?gu=jongno")
        XCTAssertEqual(path("/en/items/42/districts?gu=mapo#chart"), "/en/items/42/districts?gu=mapo")
        XCTAssertEqual(path("/ja/items/42/districts?gu=seoul"), "/ja/items/42/districts?gu=seoul")
        XCTAssertEqual(path("/items/42/districts?gu=mapo&gu=jongno"), "/items/42/districts")
        XCTAssertEqual(path("/items/42/districts?gu=mapo&redirect=https://evil.example"), "/items/42/districts")
        XCTAssertEqual(path("/items/42/districts?gu=https%3A%2F%2Fevil.example"), "/items/42/districts")
        XCTAssertEqual(path("/items/42/districts?gu=%2F%2Fevil.example"), "/items/42/districts")
        XCTAssertEqual(path("/settings?gu=mapo"), "/settings")
        XCTAssertNil(path("/api/items/42/districts?gu=mapo"))
    }
    func testOfflineOriginAndPathAreExact() {
        let offline = URL(string: "capacitor://localhost/offline.html")!
        XCTAssertTrue(PriceViewPolicy.offline(offline, expected: offline))
        XCTAssertFalse(PriceViewPolicy.offline(URL(string: "https://localhost/offline.html"), expected: offline))
        XCTAssertFalse(PriceViewPolicy.offline(URL(string: "capacitor://localhost/offline.html?path=x"), expected: offline))
        XCTAssertFalse(PriceViewPolicy.offline(URL(string: "capacitor://localhost/other"), expected: offline))
    }
    func testLimitedPreferencesAndExternalScheme() {
        XCTAssertTrue(PriceViewPolicy.validPreference("pv.favorites", "apple,napa-cabbage"))
        XCTAssertTrue(PriceViewPolicy.validPreference("pv.lang", "ja"))
        XCTAssertFalse(PriceViewPolicy.validPreference("latitude", "37.5"))
        XCTAssertFalse(PriceViewPolicy.validPreference("pv.district", "https://evil.com"))
        XCTAssertFalse(PriceViewPolicy.allowExternal(URL(string: "javascript:alert(1)")!))
        XCTAssertFalse(PriceViewPolicy.allowExternal(URL(string: "https://a@evil.com")!))
        XCTAssertTrue(PriceViewPolicy.allowExternal(URL(string: "https://github.com")!))
    }
    func testOnlyNetworkTransportFailuresEnableAutomaticRecovery() {
        XCTAssertTrue(PriceViewPolicy.isTransportFailure(URLError(.cannotConnectToHost)))
        XCTAssertTrue(PriceViewPolicy.isTransportFailure(URLError(.networkConnectionLost)))
        XCTAssertTrue(PriceViewPolicy.isTransportFailure(URLError(.notConnectedToInternet)))
        XCTAssertFalse(PriceViewPolicy.isTransportFailure(URLError(.cancelled)))
        XCTAssertFalse(PriceViewPolicy.isTransportFailure(URLError(.badServerResponse)))
        XCTAssertFalse(PriceViewPolicy.isTransportFailure(NSError(domain: "WebKitErrorDomain", code: 102)))
    }
}
