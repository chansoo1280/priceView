import Foundation
import Capacitor
import WebKit

/// A narrow app-local UserDefaults bridge and offline-only probe of the trusted origin; no arbitrary storage or networking.
@objc(PriceViewState)
final class PriceViewState: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PriceViewState"
    let jsName = "PriceViewState"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPreferences", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPreference", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "rememberPath", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getOfflineState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "probeConnection", returnType: CAPPluginReturnPromise)
    ]
    static let lastPathKey = "priceview.lastPath"
    static var transportFailure = false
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
            call.resolve(["path": safe, "autoReconnect": Self.transportFailure])
        }
    }
    // No URL supplied by JavaScript. Only a read-only HEAD to the same validated last page,
    // from the local offline origin, ignoring redirects and credentials/cookies.
    @objc func probeConnection(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let config = self.bridge?.config, Self.transportFailure,
                  PriceViewPolicy.offline(self.webView?.url, expected: config.errorPathURL) else {
                call.reject("Transport recovery only"); return
            }
            let saved = UserDefaults.standard.string(forKey: Self.lastPathKey) ?? "/"
            let path = PriceViewPolicy.pagePath(URL(string: saved, relativeTo: config.serverURL)?.absoluteURL, origin: config.serverURL) ?? "/"
            guard let url = URL(string: path, relativeTo: config.serverURL)?.absoluteURL,
                  PriceViewPolicy.sameOrigin(url, config.serverURL) else { call.resolve(["reachable": false]); return }
            var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 4)
            request.httpMethod = "HEAD"
            let configuration = URLSessionConfiguration.ephemeral
            configuration.httpShouldSetCookies = false
            configuration.httpCookieStorage = nil
            configuration.urlCredentialStorage = nil
            let session = URLSession(configuration: configuration, delegate: NoProbeRedirects(), delegateQueue: nil)
            session.dataTask(with: request) { _, response, _ in
                let http = response as? HTTPURLResponse
                let reachable = http.map { (200..<300).contains($0.statusCode) && PriceViewPolicy.sameOrigin($0.url, config.serverURL) } ?? false
                session.finishTasksAndInvalidate()
                DispatchQueue.main.async {
                    guard PriceViewPolicy.offline(self.webView?.url, expected: config.errorPathURL) else { call.reject("Offline page only"); return }
                    call.resolve(["reachable": reachable])
                }
            }.resume()
        }
    }
}

private final class NoProbeRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}