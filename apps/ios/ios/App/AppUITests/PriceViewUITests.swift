import XCTest
import CoreLocation
import UIKit

final class PriceViewUITests: XCTestCase {
    override func setUpWithError() throws { continueAfterFailure = false }

    // Actual candidate Next web in the integration job, not a replacement UI.
    func testOnboardingHomeSettingsAndRelaunch() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 20))
        let skip = web.buttons["건너뛰기"]
        // First run can hydrate slowly on a cold hosted simulator. Assert and tap the visible control; never silently skip onboarding.
        XCTAssertTrue(skip.waitForExistence(timeout: 60), app.debugDescription)
        skip.tap()
        XCTAssertTrue(web.staticTexts["우리 동네 물가"].waitForExistence(timeout: 60))
        let settings = web.links["설정"]
        XCTAssertTrue(settings.waitForExistence(timeout: 10))
        settings.tap()
        XCTAssertTrue(web.staticTexts["현재 앱 버전"].waitForExistence(timeout: 15))
        XCTAssertFalse(web.buttons["업데이트 확인"].exists)
        let info = web.staticTexts["1.0"]
        XCTAssertTrue(info.waitForExistence(timeout: 10))
        app.terminate()
        app.launch()
        XCTAssertTrue(web.staticTexts["우리 동네 물가"].waitForExistence(timeout: 60))
        XCTAssertFalse(web.buttons["건너뛰기"].exists)
    }

    // A deterministic local bridge fixture verifies native policy independent of the DB.
    // This is not an actual price UI test; the workflow reports the jobs separately.
    func testNativeBoundaryAndOfflineRetry() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.staticTexts["네이티브 연결 시험"].waitForExistence(timeout: 60))
        web.links["지역 상세 열기"].tap()
        XCTAssertTrue(web.staticTexts["마포구 연결 시험"].waitForExistence(timeout: 10))
        let save = web.buttons["환경설정 저장"]
        save.tap()
        XCTAssertTrue(web.staticTexts["저장 확인"].waitForExistence(timeout: 10))
        web.buttons["허용하지 않는 이동 시도"].tap()
        XCTAssertTrue(web.staticTexts["네이티브 연결 시험"].waitForExistence(timeout: 5))
        web.links["서버 오류 열기"].tap()
        XCTAssertTrue(web.buttons["다시 시도"].waitForExistence(timeout: 20))
        web.buttons["다시 시도"].tap()
        XCTAssertTrue(web.staticTexts["마포구 연결 시험"].waitForExistence(timeout: 20))
    }

    // The actual server stops listening; no HTTP response or JavaScript network mock.
    func testNativeTransportOutageRecoversWithoutTap() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        let districtLink = web.links["지역 상세 열기"]
        visible(districtLink, in: web)
        districtLink.tap()
        // On a heavily loaded simulator the accessibility snapshot may precede
        // the active content after launch. A real second tap is allowed only
        // if the destination is absent and the original home is still visible.
        let region = web.staticTexts["마포구 연결 시험"]
        if !region.waitForExistence(timeout: 30) {
            XCTAssertTrue(web.staticTexts["홈 연결 시험"].exists, app.debugDescription)
            visible(districtLink, in: web)
            districtLink.tap()
        }
        XCTAssertTrue(region.waitForExistence(timeout: 60), app.debugDescription)
        let outage = web.links["연결 끊김 시험"]
        visible(outage, in: web)
        outage.tap()
        XCTAssertTrue(web.buttons["다시 시도"].waitForExistence(timeout: 20), app.debugDescription)
        // No tap: restoration must navigate back to the known page by itself.
        XCTAssertTrue(web.staticTexts["마포구 연결 시험"].waitForExistence(timeout: 70), app.debugDescription)
        XCTAssertFalse(web.buttons["다시 시도"].exists)
    }

    // Real TCP connection loss, app process termination and relaunch, then automatic
    // recovery. The fixture returns a different visible result when the gu context is lost.
    func testNativeOfflineRelaunchRetainsDistrictComparisonContext() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        let comparison = web.links["조회 구 비교 열기"]
        XCTAssertTrue(comparison.waitForExistence(timeout: 60))
        visible(comparison, in: web)
        comparison.tap()
        let expected = web.staticTexts["종로구 조회 비교"]
        XCTAssertTrue(expected.waitForExistence(timeout: 30), app.debugDescription)
        let outage = web.links["앱 재시작 연결 끊김 시험"]
        XCTAssertTrue(outage.waitForExistence(timeout: 10))
        visible(outage, in: web)
        outage.tap()
        let retry = web.buttons["다시 시도"]
        XCTAssertTrue(retry.waitForExistence(timeout: 25), app.debugDescription)
        app.terminate()
        app.launch()
        // Slow shared Mac launch can itself consume >75s; the fixture keeps its actual
        // listener down for 180s. Do not accept an online fresh home in place of offline.
        XCTAssertTrue(retry.waitForExistence(timeout: 40), "Relaunch during the actual TCP outage must still land on the bundled offline page. " + app.debugDescription)
        XCTAssertTrue(expected.waitForExistence(timeout: 230), app.debugDescription)
        XCTAssertFalse(web.staticTexts["조회 구 정보 분실"].exists)
        XCTAssertFalse(retry.exists)
    }

    func testNativeUserLinkOpensSafariAndReturns() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        let link = web.links["외부 브라우저 열기"]
        XCTAssertTrue(link.waitForExistence(timeout: 60))
        visible(link, in: web)
        link.tap()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30))
        app.activate()
        XCTAssertTrue(web.staticTexts["네이티브 연결 시험"].waitForExistence(timeout: 30))
    }


    // The reset UI exists only in the loopback simulator harness. A successful
    // reset is observed before the actual Next app loads; this avoids mistaking
    // retained WKWebView storage for native UserDefaults restoration.
    private func resetWebStorageAndLaunch(_ app: XCUIApplication, mode: String) -> XCUIElement {
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launchEnvironment = ["PRICEVIEW_UI_TEST_RESET": mode]
        app.launch()
        XCTAssertTrue(app.staticTexts["웹 저장소 삭제 완료"].waitForExistence(timeout: 30), app.debugDescription)
        app.buttons["계속"].tap()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 40))
        return web
    }

    private func showLastIntroCard(_ web: XCUIElement) {
        XCTAssertTrue(web.staticTexts["서울 생필품 물가를 한눈에"].waitForExistence(timeout: 60))
        web.buttons["다음"].tap()
        XCTAssertTrue(web.staticTexts["지금 살 때인지 알려 드려요"].waitForExistence(timeout: 15))
        web.buttons["다음"].tap()
        XCTAssertTrue(web.staticTexts["우리 동네부터 볼까요?"].waitForExistence(timeout: 15))
    }

    private func labelledControl(_ web: XCUIElement, _ label: String) -> XCUIElement {
        // The actual <select> is an AX Other element. The associated visually
        // hidden StaticText has the same name/value-of-label, and must not be selected.
        web.otherElements.matching(NSPredicate(format: "label == %@ AND value != nil", label)).firstMatch
    }

    // WKWebView HTML selects use a genuine iOS picker or option menu depending on runtime.
    // Match the visible option name, never an internal option value.
    private func chooseOption(_ app: XCUIApplication, _ control: XCUIElement, _ option: String) {
        XCTAssertTrue(control.waitForExistence(timeout: 25), app.debugDescription)
        control.tap()
        let wheel = app.pickerWheels.firstMatch
        let visibleOption = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", option)).firstMatch
        // The initial menu may not show Mapo in the first viewport of 26 districts.
        // Scroll the real picker/menu instead of choosing a hidden option via the DOM.
        if !wheel.waitForExistence(timeout: 2) {
            for _ in 0..<8 where !visibleOption.isHittable { app.swipeUp() }
        }
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            wheel.exists || (visibleOption.exists && visibleOption.isHittable)
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 20), .completed, app.debugDescription)
        if wheel.exists {
            wheel.adjust(toPickerWheelValue: option)
            let done = app.buttons.matching(NSPredicate(format: "label IN %@", ["Done", "완료"])).firstMatch
            XCTAssertTrue(done.waitForExistence(timeout: 10), app.debugDescription)
            done.tap()
        } else {
            visibleOption.tap()
        }
    }

    private func expectValue(_ control: XCUIElement, contains value: String, app: XCUIApplication) {
        let predicate = NSPredicate { _, _ in control.exists && (control.value as? String)?.contains(value) == true }
        XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: nil)], timeout: 35), .completed, app.debugDescription)
    }

    private func visible(_ element: XCUIElement, in web: XCUIElement) {
        XCTAssertTrue(element.waitForExistence(timeout: 30), web.debugDescription)
        for _ in 0..<6 where !element.isHittable { web.swipeUp() }
        XCTAssertTrue(element.isHittable, web.debugDescription)
    }

    private func tab(_ web: XCUIElement, _ title: String) -> XCUIElement {
        // ARIA tabs can appear as buttons or a named tab in the WebKit AX tree.
        let button = web.buttons[title]
        if button.exists { return button }
        return web.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch
    }

    private func dragPanel(_ web: XCUIElement, at tile: XCUIElement, direction: Int) {
        // A tile link's AX frame is only its text (~33 pt), too narrow to guarantee
        // a real category swipe. Use the web viewport width at the visible tile's y.
        let y = (tile.frame.midY - web.frame.minY) / web.frame.height
        XCTAssertTrue(y > 0.1 && y < 0.9, "Swipe must begin on visible category content.")
        let start = web.coordinate(withNormalizedOffset: CGVector(dx: direction < 0 ? 0.85 : 0.15, dy: y))
        let end = web.coordinate(withNormalizedOffset: CGVector(dx: direction < 0 ? 0.15 : 0.85, dy: y))
        start.press(forDuration: 0.03, thenDragTo: end)
    }

    func testY1FirstRunLocationDeniedOutsideSeoulAndAllowed() {
        let app = XCUIApplication()
        app.resetAuthorizationStatus(for: .location)
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 35.1796, longitude: 129.0756)) // Busan, synthetic coordinate
        defer { XCUIDevice.shared.location = nil }
        let intro = resetWebStorageAndLaunch(app, mode: "all")
        showLastIntroCard(intro)
        intro.buttons["내 위치로 찾기"].tap()
        tapPermission(["Don't Allow", "Don’t Allow", "허용 안 함", "허용하지 않음"])
        XCTAssertTrue(intro.staticTexts["위치 권한이 없어요. 동네를 직접 골라 주세요."].waitForExistence(timeout: 30))
        XCTAssertTrue(labelledControl(intro, "직접 고르기").exists)
        // A repeated denied request should retain the manual choice (no fabricated permission response).
        intro.buttons["내 위치로 찾기"].tap()
        XCTAssertTrue(intro.staticTexts["위치 권한이 없어요. 동네를 직접 골라 주세요."].waitForExistence(timeout: 30))
        XCTAssertTrue(intro.buttons["시작"].isHittable)
        app.terminate()
        app.resetAuthorizationStatus(for: .location)
        let allowed = resetWebStorageAndLaunch(app, mode: "all")
        showLastIntroCard(allowed)
        allowed.buttons["내 위치로 찾기"].tap()
        tapPermission(["Allow While Using App", "Allow While Using the App", "앱을 사용하는 동안 허용", "앱 사용 중 허용"])
        XCTAssertTrue(allowed.staticTexts["서울 안에서만 자동으로 고를 수 있어요."].waitForExistence(timeout: 40), app.debugDescription)
        XCTAssertTrue(allowed.buttons["시작"].isHittable)
        // Change the real simulator location, not the page's geolocation API. A new request
        // completes the first-run flow into Mapo without another simulated permission.
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 37.5663, longitude: 126.9019))
        allowed.buttons["내 위치로 찾기"].tap()
        XCTAssertTrue(allowed.staticTexts["우리 동네 물가"].waitForExistence(timeout: 40))
        expectValue(labelledControl(allowed, "동네 선택"), contains: "마포구", app: app)
    }

    func testY2ActualTouchSearchMarketChartAndComparison() {
        let app = XCUIApplication()
        let web = launchHome(app)
        let district = labelledControl(web, "동네 선택")
        XCTAssertTrue(district.waitForExistence(timeout: 20))
        if (district.value as? String)?.contains("마포구") != true { chooseOption(app, district, "마포구") }
        expectValue(district, contains: "마포구", app: app)
        let header = web.otherElements["banner"].staticTexts["우리 동네 물가"].firstMatch
        let searchField = web.searchFields["품목 검색"]
        let search = searchField.exists ? searchField : web.textFields["품목 검색"]
        XCTAssertTrue(header.waitForExistence(timeout: 30))
        let beforeY = header.frame.minY
        let trend = tab(web, "가격 동향")
        XCTAssertTrue(trend.isHittable)
        let firstVegetable = web.links["배추"]
        XCTAssertTrue(firstVegetable.waitForExistence(timeout: 30))
        let beforeTile = firstVegetable.frame.minY
        web.swipeUp()
        let scrolled = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            firstVegetable.frame.minY < beforeTile - 30
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [scrolled], timeout: 15), .completed, app.debugDescription)
        XCTAssertEqual(header.frame.minY, beforeY, accuracy: 5)
        XCTAssertTrue(search.isHittable)
        // Physical gestures on the WKWebView content, with both long and short panels.
        web.swipeDown()
        visible(firstVegetable, in: web)
        dragPanel(web, at: firstVegetable, direction: -1)
        let apple = web.links["사과"]
        XCTAssertTrue(apple.waitForExistence(timeout: 20), app.debugDescription)
        XCTAssertTrue(apple.isHittable, app.debugDescription)
        XCTAssertTrue(tab(web, "과일").isSelected)
        dragPanel(web, at: apple, direction: 1)
        XCTAssertTrue(firstVegetable.waitForExistence(timeout: 20), app.debugDescription)
        XCTAssertTrue(tab(web, "채소").isSelected)
        XCTAssertTrue(firstVegetable.isHittable, app.debugDescription)
        // Native XCTest input; no JS filling, DOM evaluation, or simulated page search.
        XCTAssertTrue(search.isHittable)
        search.tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 15), app.debugDescription)
        search.typeText("고구마")
        let match = web.links.matching(NSPredicate(format: "label BEGINSWITH %@", "고구마 100g")).firstMatch
        XCTAssertTrue(match.waitForExistence(timeout: 20), app.debugDescription)
        match.tap()
        XCTAssertTrue(web.staticTexts["감자·고구마"].waitForExistence(timeout: 40))
        let supermarket = tab(web, "대형마트")
        XCTAssertTrue(supermarket.waitForExistence(timeout: 20))
        supermarket.tap()
        let chart = web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "고구마 100g")).firstMatch
        XCTAssertTrue(chart.waitForExistence(timeout: 25))
        // The synthetic fixture has a distinct supermarket price (2,222원).
        let price = web.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "2,222")).firstMatch
        let changed = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            supermarket.isSelected || chart.label.contains("2,222") || price.exists
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [changed], timeout: 20), .completed, app.debugDescription)
        chart.tap()
        let note = web.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "최근 12개월 월평균")).firstMatch
        visible(note, in: web)
        let compare = web.links["구별 가격 보기 ›"].firstMatch
        visible(compare, in: web)
        compare.tap()
        let comparisonHeader = web.otherElements["banner"].staticTexts["고구마 100g"].firstMatch
        XCTAssertTrue(comparisonHeader.waitForExistence(timeout: 40), app.debugDescription)
        XCTAssertTrue(web.links.matching(NSPredicate(format: "label BEGINSWITH %@", "서울 전체")).firstMatch.waitForExistence(timeout: 30))
        XCTAssertTrue(web.links.matching(NSPredicate(format: "label BEGINSWITH %@", "마포구")).firstMatch.waitForExistence(timeout: 30))
        visible(web.buttons["뒤로"], in: web)
        web.buttons["뒤로"].tap()
        XCTAssertTrue(web.staticTexts["감자·고구마"].waitForExistence(timeout: 35))
        web.links["홈으로"].tap()
        XCTAssertTrue(header.waitForExistence(timeout: 30))
    }

    func testY3PreferencesRelaunchAndActualWebStorageLoss() {
        let app = XCUIApplication()
        let web = resetWebStorageAndLaunch(app, mode: "all")
        showLastIntroCard(web)
        chooseOption(app, labelledControl(web, "직접 고르기"), "마포구")
        web.buttons["시작"].tap()
        XCTAssertTrue(web.staticTexts["우리 동네 물가"].waitForExistence(timeout: 40))
        expectValue(labelledControl(web, "동네 선택"), contains: "마포구", app: app)
        // Enter via the real search result (verified in Y2), not a short/offscreen
        // category-tile AX frame. Confirm navigation before looking for the toggle.
        let searchField = web.searchFields["품목 검색"]
        let search = searchField.exists ? searchField : web.textFields["품목 검색"]
        XCTAssertTrue(search.waitForExistence(timeout: 20), app.debugDescription)
        search.tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 15), app.debugDescription)
        search.typeText("고구마")
        let result = web.links.matching(NSPredicate(format: "label BEGINSWITH %@", "고구마 100g")).firstMatch
        XCTAssertTrue(result.waitForExistence(timeout: 20), app.debugDescription)
        result.tap()
        let groupHeader = web.otherElements["banner"].staticTexts["감자·고구마"].firstMatch
        XCTAssertTrue(groupHeader.waitForExistence(timeout: 40), app.debugDescription)
        // A pressed HTML button may be exposed by WebKit as a toggle/Other.
        let favorite = tab(web, "즐겨찾기에 추가")
        visible(favorite, in: web)
        favorite.tap()
        XCTAssertTrue(tab(web, "즐겨찾기에서 빼기").waitForExistence(timeout: 15), app.debugDescription)
        let marketChoice = tab(web, "대형마트")
        visible(marketChoice, in: web)
        marketChoice.tap()
        let chosenMarket = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            marketChoice.isSelected || web.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "2,222")).firstMatch.exists ||
                web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", "고구마 100g", "2,222")).firstMatch.exists
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [chosenMarket], timeout: 20), .completed, app.debugDescription)
        web.links["홈으로"].tap()
        XCTAssertTrue(web.links["설정"].waitForExistence(timeout: 30))
        web.links["설정"].tap()
        chooseOption(app, labelledControl(web, "언어 / Language"), "English")
        XCTAssertTrue(web.staticTexts["Settings"].firstMatch.waitForExistence(timeout: 30), app.debugDescription)
        web.buttons["Back"].tap()
        XCTAssertTrue(web.staticTexts["Prices in My Area"].waitForExistence(timeout: 30))
        app.terminate()
        app.launchEnvironment = [:]
        app.launch()
        let english = app.webViews.firstMatch
        XCTAssertTrue(english.staticTexts["Prices in My Area"].waitForExistence(timeout: 50), app.debugDescription)
        expectValue(labelledControl(english, "Choose a district"), contains: "Mapo-gu", app: app)
        // Verify the genuine storage deletion, then recover from native UserDefaults.
        app.terminate()
        let recovered = resetWebStorageAndLaunch(app, mode: "web-storage")
        XCTAssertTrue(recovered.staticTexts["Prices in My Area"].waitForExistence(timeout: 60), app.debugDescription)
        expectValue(labelledControl(recovered, "Choose a district"), contains: "Mapo-gu", app: app)
        let favorites = tab(recovered, "Favorites")
        visible(favorites, in: recovered)
        favorites.tap()
        let saved = recovered.links["Potato, Sweet potato"]
        visible(saved, in: recovered)
        saved.tap()
        XCTAssertTrue(tab(recovered, "Remove from favorites").waitForExistence(timeout: 30), app.debugDescription)
        let chart = recovered.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Sweet potato, 100g")).firstMatch
        XCTAssertTrue(chart.waitForExistence(timeout: 20), app.debugDescription)
        let market = tab(recovered, "Supermarkets")
        let price = recovered.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "2,222")).firstMatch
        let selected = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            market.isSelected || chart.label.contains("2,222") || price.exists
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [selected], timeout: 20), .completed, app.debugDescription)
        // Restore Korean for pre-existing Korean location and safe-area tests.
        recovered.links["Home"].tap()
        XCTAssertTrue(recovered.staticTexts["Prices in My Area"].waitForExistence(timeout: 30))
        XCTAssertTrue(recovered.links["Settings"].waitForExistence(timeout: 30))
        recovered.links["Settings"].tap()
        chooseOption(app, labelledControl(recovered, "언어 / Language"), "한국어")
        XCTAssertTrue(recovered.staticTexts["설정"].firstMatch.waitForExistence(timeout: 30))
        recovered.buttons["뒤로"].tap()
        XCTAssertTrue(recovered.staticTexts["우리 동네 물가"].waitForExistence(timeout: 30))
        app.launchEnvironment = [:]
    }

    private func launchHome(_ app: XCUIApplication) -> XCUIElement {
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        let home = web.staticTexts["우리 동네 물가"]
        let skip = web.buttons["건너뛰기"]
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in home.exists || skip.exists }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 70), .completed, app.debugDescription)
        if skip.exists { skip.tap() }
        XCTAssertTrue(home.waitForExistence(timeout: 60))
        return web
    }

    private func tapPermission(_ labels: [String], timeout: TimeInterval = 50) {
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let app = XCUIApplication()
        // Expected system prompt. Query visible localized titles from both system/app hierarchies.
        let predicate = NSPredicate(format: "label IN %@", labels)
        let systemButton = springboard.buttons.matching(predicate).firstMatch
        let appButton = app.buttons.matching(predicate).firstMatch
        let visible = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in systemButton.exists || appButton.exists }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [visible], timeout: timeout), .completed, springboard.debugDescription)
        if systemButton.exists { systemButton.tap() } else { appButton.tap() }
    }

    // The OS supplies coordinates through Core Location, not a JavaScript geolocation stub.
    func testZLocationDeniedAndAllowedOnActualCandidate() {
        let app = XCUIApplication()
        app.resetAuthorizationStatus(for: .location)
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 37.5663, longitude: 126.9019)) // Mapo
        let web = launchHome(app)
        let locate = web.buttons["내 위치로 동네 찾기"]
        XCTAssertTrue(locate.waitForExistence(timeout: 20))
        locate.tap()
        tapPermission(["Don't Allow", "Don’t Allow", "허용 안 함", "허용하지 않음"])
        XCTAssertTrue(web.staticTexts["위치 권한이 없어요. 동네를 직접 골라 주세요."].waitForExistence(timeout: 30), app.debugDescription)
        app.terminate()
        app.resetAuthorizationStatus(for: .location)
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 37.5663, longitude: 126.9019))
        let reopened = launchHome(app)
        reopened.buttons["내 위치로 동네 찾기"].tap()
        tapPermission(["Allow While Using App", "Allow While Using the App", "앱을 사용하는 동안 허용", "앱 사용 중 허용"])
        // The actual selected district is visible in the header. Either a newly selected value or
        // the already-here message is valid when this simulator previously chose Mapo.
        let district = reopened.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND value CONTAINS %@", "동네 선택", "마포구")).firstMatch
        let selected = reopened.staticTexts["지금 보고 있는 마포구가 내 위치예요."]
        let exact = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in district.exists || selected.exists }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [exact], timeout: 40), .completed, app.debugDescription)
        XCUIDevice.shared.location = nil
    }

    private func openLocationSettings(_ settings: XCUIApplication) -> XCUIElement {
        settings.launch()
        let master = settings.switches.matching(NSPredicate(format: "label IN %@", ["Location Services", "위치 서비스"])).firstMatch
        // iOS 27 renders this row as a Button with a changing suffix, e.g.
        // "Location Services, 1 while using". Match the visible prefix, not a cell or identifier.
        let location = settings.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@", "Location Services", "위치 서비스")).firstMatch
        let privacy = settings.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@ OR label BEGINSWITH %@", "Privacy & Security", "Privacy and Security", "개인정보 보호 및 보안")).firstMatch
        let privacyPanel = settings.navigationBars.matching(NSPredicate(format: "identifier IN %@", ["Privacy & Security", "Privacy and Security", "개인정보 보호 및 보안"])).firstMatch
        for _ in 0..<4 {
            if master.exists { return master }
            if privacyPanel.exists {
                for _ in 0..<12 where !location.isHittable { settings.swipeDown() }
                XCTAssertTrue(location.isHittable, settings.debugDescription)
                location.tap()
                XCTAssertTrue(master.waitForExistence(timeout: 25), settings.debugDescription)
                return master
            }
            if location.isHittable { location.tap(); XCTAssertTrue(master.waitForExistence(timeout: 25)); return master }
            if privacy.isHittable { privacy.tap(); continue }
            let back = settings.navigationBars.buttons.firstMatch
            if back.exists && back.isHittable { back.tap() } else { break }
        }
        for _ in 0..<12 where !privacy.isHittable { settings.swipeUp() }
        XCTAssertTrue(privacy.isHittable, settings.debugDescription)
        privacy.tap()
        XCTAssertTrue(privacyPanel.waitForExistence(timeout: 25), settings.debugDescription)
        for _ in 0..<12 where !location.isHittable { settings.swipeDown() }
        XCTAssertTrue(location.isHittable, settings.debugDescription)
        location.tap()
        XCTAssertTrue(master.waitForExistence(timeout: 25), settings.debugDescription)
        return master
    }
    private func switchControl(_ row: XCUIElement) -> XCUIElement {
        // iOS Settings exposes an outer labeled row and a real inner switch at the right.
        // The CI accessibility tree proved that tapping the row center does not toggle it.
        let inner = row.switches.firstMatch
        XCTAssertTrue(inner.exists, row.debugDescription)
        return inner
    }

    func testZLocationReducedAccuracyPermission() throws {
        // This iOS simulator's first authorization alert has only Allow Once / Allow While Using
        // App / Don't Allow. Use the genuine per-app Settings precision control if present.
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        _ = openLocationSettings(settings)
        let row = settings.cells.matching(NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@ OR label BEGINSWITH %@", "Seoul Prices", "알고싶은 서울물가", "알고싶은 물가")).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 25), settings.debugDescription)
        XCTAssertTrue((row.value as? String)?.contains("While Using") == true || (row.value as? String)?.contains("사용") == true, settings.debugDescription)
        row.tap()
        // Ensure app is actually permitted even if the preceding exact path failed.
        let whileUsing = settings.cells.matching(NSPredicate(format: "label IN %@", ["While Using the App", "While Using App", "앱을 사용하는 동안", "앱 사용 중"])).firstMatch
        if whileUsing.exists { whileUsing.tap() }
        let precise = settings.switches.matching(NSPredicate(format: "label CONTAINS[c] %@ OR label CONTAINS %@", "Precise Location", "정확한 위치")).firstMatch
        try XCTSkipUnless(precise.waitForExistence(timeout: 15), "This Simulator runtime exposes no per-app precision switch; reduced accuracy must be verified on a supported runtime/device. \(settings.debugDescription)")
        let inner = switchControl(precise)
        if (precise.value as? String) == "0" { inner.tap() }
        XCTAssertEqual(precise.value as? String, "1")
        inner.tap()
        XCTAssertEqual(precise.value as? String, "0")
        defer {
            settings.activate()
            if precise.exists && (precise.value as? String) == "0" { switchControl(precise).tap() }
        }
        let app = XCUIApplication()
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 37.5663, longitude: 126.9019))
        defer { XCUIDevice.shared.location = nil }
        let web = launchHome(app)
        let selector = web.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND value != nil", "동네 선택")).firstMatch
        XCTAssertTrue(selector.waitForExistence(timeout: 20))
        let initial = selector.value as? String
        web.buttons["내 위치로 동네 찾기"].tap()
        // Reduced accuracy cannot be required to land in an exact district; show a district or an actionable fallback.
        let result = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            let districtChanged = selector.exists && (selector.value as? String) != initial
            let outcome = web.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@ OR label == %@ OR label == %@", "지금 보고 있는", "서울 안에서만 자동으로 고를 수 있어요.", "위치를 찾지 못했어요. 동네를 직접 골라 주세요.")).firstMatch
            return districtChanged || outcome.exists
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [result], timeout: 40), .completed, app.debugDescription)
        XCTAssertFalse(web.staticTexts["위치 권한이 없어요. 동네를 직접 골라 주세요."].exists)
    }

    // Uses iOS Settings itself; simctl privacy revoke is not a substitute for global services off.
    func testZLocationServicesDisabledProvidesManualChoice() {
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        let toggle = openLocationSettings(settings)
        let inner = switchControl(toggle)
        XCTAssertEqual(toggle.value as? String, "1")
        defer {
            settings.activate()
            if toggle.exists && (toggle.value as? String) == "0" { switchControl(toggle).tap() }
        }
        inner.tap()
        let predicate = NSPredicate(format: "label IN %@", ["Turn Off", "끄기", "비활성화"])
        let confirm = settings.buttons.matching(predicate).firstMatch
        let spring = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons.matching(predicate).firstMatch
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in (toggle.value as? String) == "0" || confirm.exists || spring.exists }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 25), .completed, settings.debugDescription)
        if confirm.exists { confirm.tap() } else if spring.exists { spring.tap() }
        let disabled = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in (toggle.value as? String) == "0" }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [disabled], timeout: 20), .completed, settings.debugDescription)
        let app = XCUIApplication()
        let web = launchHome(app)
        web.buttons["내 위치로 동네 찾기"].tap()
        XCTAssertTrue(web.staticTexts["위치를 찾지 못했어요. 동네를 직접 골라 주세요."].waitForExistence(timeout: 40), app.debugDescription)
        XCTAssertTrue(web.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "동네 선택")).firstMatch.exists)
    }
    private func assertLightStatusBar() {
        guard let image = XCUIScreen.main.screenshot().image.cgImage else { XCTFail("No real simulator screenshot"); return }
        // Exclude the center camera cutout. Sample both side bands at the system clock/icon height.
        let width = image.width, height = image.height
        let x = Int(Double(width) * 0.06), y = Int(Double(height) * 0.018)
        let bandW = Int(Double(width) * 0.29), bandH = Int(Double(height) * 0.045)
        var light = 0, dark = 0, count = 0
        for bandX in [x, width - x - bandW] {
            guard let band = image.cropping(to: CGRect(x: bandX, y: y, width: bandW, height: bandH)) else { XCTFail("Cannot crop status bar"); return }
            var rgba = [UInt8](repeating: 0, count: bandW * bandH * 4)
            let ok = rgba.withUnsafeMutableBytes { bytes -> Bool in
                guard let ctx = CGContext(data: bytes.baseAddress, width: bandW, height: bandH, bitsPerComponent: 8, bytesPerRow: bandW*4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                ctx.draw(band, in: CGRect(x: 0, y: 0, width: bandW, height: bandH)); return true
            }
            XCTAssertTrue(ok)
            for i in stride(from: 0, to: rgba.count, by: 4) {
                let r = Int(rgba[i]), g = Int(rgba[i+1]), b = Int(rgba[i+2])
                if abs(r-236) <= 12 && abs(g-237) <= 12 && abs(b-239) <= 12 { light += 1 }
                if max(r,g,b) < 100 { dark += 1 }
                count += 1
            }
        }
        XCTAssertGreaterThan(Double(light)/Double(count), 0.45, "Real status bar must remain light")
        XCTAssertGreaterThan(Double(dark)/Double(count), 0.003, "Real status-bar clock/icon must remain dark")
    }
    func testZSettingsBackAndSafeAreaInPortraitAndDarkAppearance() {
        let app = XCUIApplication()
        let device = XCUIDevice.shared
        let previousAppearance = device.appearance
        defer { device.orientation = .portrait; device.appearance = previousAppearance }
        device.orientation = .portrait
        let web = launchHome(app)
        let home = web.otherElements["banner"].staticTexts["우리 동네 물가"].firstMatch
        XCTAssertTrue(home.waitForExistence(timeout: 30))
        // Real simulator accessibility frames in points, not the DOM or a mocked CSS variable.
        XCTAssertGreaterThanOrEqual(home.frame.minY, 24, "Header must not overlap the top system area")
        XCTAssertLessThan(home.frame.maxY, app.frame.maxY)
        assertLightStatusBar()
        let settings = web.links["설정"]
        XCTAssertTrue(settings.isHittable)
        settings.tap()
        XCTAssertTrue(web.links["개인정보처리방침"].waitForExistence(timeout: 30))
        web.links["개인정보처리방침"].tap()
        XCTAssertTrue(web.staticTexts["개인정보처리방침"].firstMatch.waitForExistence(timeout: 30))
        web.buttons["뒤로"].tap()
        XCTAssertTrue(settingsPageVisible(web))
        web.buttons["뒤로"].tap()
        XCTAssertTrue(home.waitForExistence(timeout: 30))
        device.appearance = .dark
        XCTAssertTrue(home.waitForExistence(timeout: 20))
        XCTAssertGreaterThanOrEqual(home.frame.minY, 24)
        assertLightStatusBar()
        XCTAssertTrue(web.links["설정"].isHittable)
        // The existing iOS app supports landscape. Require the rotated layout to remain usable;
        // do not import Android's portrait lock as an iOS requirement.
        device.orientation = .landscapeLeft
        XCTAssertTrue(home.waitForExistence(timeout: 30))
        XCTAssertTrue(web.links["설정"].isHittable)
        // UIDevice rotation changes before UIKit commits the interface transition. Wait for the
        // web view itself to be landscape rather than sampling the root app frame immediately.
        let rotated = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            web.exists && web.frame.width > web.frame.height
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [rotated], timeout: 25), .completed, app.debugDescription)
        XCTAssertTrue(home.exists)
        XCTAssertTrue(web.links["설정"].isHittable)
    }

    private func settingsPageVisible(_ web: XCUIElement) -> Bool {
        web.links["개인정보처리방침"].waitForExistence(timeout: 30)
    }
}
