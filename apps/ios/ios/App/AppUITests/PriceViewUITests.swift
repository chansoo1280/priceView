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
        XCTAssertTrue(web.links["지역 상세 열기"].waitForExistence(timeout: 60))
        web.links["지역 상세 열기"].tap()
        XCTAssertTrue(web.staticTexts["마포구 연결 시험"].waitForExistence(timeout: 30))
        web.links["연결 끊김 시험"].tap()
        XCTAssertTrue(web.buttons["다시 시도"].waitForExistence(timeout: 20), app.debugDescription)
        // No tap: restoration must navigate back to the known page by itself.
        XCTAssertTrue(web.staticTexts["마포구 연결 시험"].waitForExistence(timeout: 70), app.debugDescription)
        XCTAssertFalse(web.buttons["다시 시도"].exists)
    }

    func testNativeUserLinkOpensSafariAndReturns() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        let web = app.webViews.firstMatch
        let link = web.links["외부 브라우저 열기"]
        XCTAssertTrue(link.waitForExistence(timeout: 60))
        link.tap()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30))
        app.activate()
        XCTAssertTrue(web.staticTexts["네이티브 연결 시험"].waitForExistence(timeout: 30))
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
