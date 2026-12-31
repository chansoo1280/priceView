import XCTest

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
}
