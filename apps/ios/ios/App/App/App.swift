import SwiftUI
import Capacitor

#if !DEBUG
#error("PriceView iOS is development-only. Approve the packaged release architecture before enabling Release.")
#endif

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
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
