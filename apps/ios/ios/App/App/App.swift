import SwiftUI
import Foundation
import Capacitor
import WebKit

#if !DEBUG
#error("PriceView iOS is development-only. Approve the packaged release architecture before enabling Release.")
#endif

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @State private var canMountWebView = LoopbackUITestReset.request == nil
    @State private var resetResult: Bool? = nil

    var body: some Scene {
        WindowGroup {
            Group {
                if canMountWebView {
                    CapacitorView()
                } else {
                    VStack(spacing: 16) {
                        Text(resetResult == nil ? "웹 저장소 삭제 중" : resetResult == true ? "웹 저장소 삭제 완료" : "웹 저장소 삭제 실패")
                        if resetResult == true {
                            Button("계속") { canMountWebView = true }
                        }
                    }
                    .task { resetResult = await LoopbackUITestReset.apply() }
                }
            }
                // Keep interactive web content inside the real UIKit safe area. The surrounding status bar uses the same light header color.
                .background(Color(red: 236.0/255, green: 237.0/255, blue: 239.0/255).ignoresSafeArea())
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}

// This development-only launch hook simulates WKWebView storage eviction, not a mocked
// application preference. It cannot operate with a public site or a non-simulator build.
private enum LoopbackUITestReset {
    static var request: String? {
        #if DEBUG && targetEnvironment(simulator)
        guard let mode = ProcessInfo.processInfo.environment["PRICEVIEW_UI_TEST_RESET"],
              ["web-storage", "all"].contains(mode),
              let file = Bundle.main.url(forResource: "capacitor.config", withExtension: "json"),
              let bytes = try? Data(contentsOf: file),
              let config = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              let server = config["server"] as? [String: Any],
              let raw = server["url"] as? String, let url = URL(string: raw),
              url.scheme == "http", url.host == "127.0.0.1", url.port == 3215,
              url.user == nil, url.password == nil else { return nil }
        return mode
        #else
        return nil
        #endif
    }

    @MainActor static func apply() async -> Bool {
        guard let mode = request else { return false }
        if mode == "all" {
            for key in PriceViewPolicy.preferenceKeys {
                UserDefaults.standard.removeObject(forKey: "priceview.preferences." + key)
            }
            UserDefaults.standard.removeObject(forKey: PriceViewState.lastPathKey)
        }
        // Remove the actual WKWebsiteDataStore local/session storage before creating
        // the WebView. Native UserDefaults stays untouched in web-storage mode.
        let types: Set<String> = [WKWebsiteDataTypeLocalStorage, WKWebsiteDataTypeSessionStorage]
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) {
                continuation.resume()
            }
        }
        // Confirm actual deletion, rather than treating a relaunch with untouched storage as a pass.
        return await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            WKWebsiteDataStore.default().fetchDataRecords(ofTypes: types) { records in
                continuation.resume(returning: records.isEmpty)
            }
        }
    }
}
