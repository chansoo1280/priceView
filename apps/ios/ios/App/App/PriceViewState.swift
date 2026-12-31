import Foundation
import Capacitor
import WebKit

/// A narrow app-local UserDefaults bridge; no credentials, coordinates, arbitrary storage or networking.
@objc(PriceViewState)
final class PriceViewState: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PriceViewState"
    let jsName = "PriceViewState"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPreferences", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPreference", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "rememberPath", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getOfflineState", returnType: CAPPluginReturnPromise)
    ]
    static let lastPathKey = "priceview.lastPath"
    private static let prefix = "priceview.preferences."

    private var onSite: Bool {
        guard let origin = bridge?.config.serverURL else { return false }
        return PriceViewPolicy.sameOrigin(webView?.url, origin)
    }

    @objc func getPreferences(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.onSite else { call.reject("Trusted site only"); return }
            var values: [String: String] = [:]
            for key in PriceViewPolicy.preferenceKeys {
                if let value = UserDefaults.standard.string(forKey: Self.prefix + key), PriceViewPolicy.validPreference(key, value) {
                    values[key] = value
                }
            }
            call.resolve(["values": values])
        }
    }

    @objc func setPreference(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.onSite, let key = call.getString("key"), PriceViewPolicy.preferenceKeys.contains(key) else {
                call.reject("Unsupported preference"); return
            }
            if call.getBool("remove") == true {
                UserDefaults.standard.removeObject(forKey: Self.prefix + key)
            } else if let value = call.getString("value"), PriceViewPolicy.validPreference(key, value) {
                UserDefaults.standard.set(value, forKey: Self.prefix + key)
            } else {
                call.reject("Invalid preference"); return
            }
            call.resolve()
        }
    }

    @objc func rememberPath(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.onSite, let origin = self.bridge?.config.serverURL,
                  let path = PriceViewPolicy.pagePath(self.webView?.url, origin: origin),
                  self.webView?.isLoading == false else { call.reject("No completed site navigation"); return }
            UserDefaults.standard.set(path, forKey: Self.lastPathKey)
            call.resolve()
        }
    }

    @objc func getOfflineState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let config = self.bridge?.config,
                  PriceViewPolicy.offline(self.webView?.url, expected: config.errorPathURL) else {
                call.reject("Offline page only"); return
            }
            let saved = UserDefaults.standard.string(forKey: Self.lastPathKey) ?? "/"
            let url = URL(string: saved, relativeTo: config.serverURL)?.absoluteURL
            let safe = PriceViewPolicy.pagePath(url, origin: config.serverURL) ?? "/"
            call.resolve(["path": safe])
        }
    }
}
