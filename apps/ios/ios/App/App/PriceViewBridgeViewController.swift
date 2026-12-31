import Capacitor
import UIKit
import WebKit

// Preserve the official Capacitor delegate's bridge, error handling, and media rules.
// Only add stricter navigation / new-window policy and successful path tracking.
final class PriceViewBridgeViewController: CAPBridgeViewController {
    private var navigationPolicy: PriceViewNavigation?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let bridge, let webView else { return }
        bridge.registerPluginInstance(PriceViewState())
        let handler = PriceViewNavigation(
            originalNavigation: webView.navigationDelegate,
            originalUI: webView.uiDelegate,
            remote: bridge.config.serverURL,
            offlineURL: bridge.config.errorPathURL
        )
        navigationPolicy = handler
        webView.navigationDelegate = handler
        webView.uiDelegate = handler
        // The web already paints and pads the status bar using viewport-fit=cover / safe area.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        webView.backgroundColor = UIColor(red: 228.0/255, green: 230.0/255, blue: 233.0/255, alpha: 1)
    }
}

final class PriceViewNavigation: NSObject, WKNavigationDelegate, WKUIDelegate {
    private weak var originalNavigation: WKNavigationDelegate?
    private weak var originalUI: WKUIDelegate?
    private let remote: URL
    private let offlineURL: URL?

    init(originalNavigation: WKNavigationDelegate?, originalUI: WKUIDelegate?, remote: URL, offlineURL: URL?) {
        self.originalNavigation = originalNavigation
        self.originalUI = originalUI
        self.remote = remote
        self.offlineURL = offlineURL
        super.init()
    }

    // Forward unmodified optional WebKit callbacks to the Capacitor delegate, including auth.
    override func responds(to aSelector: Selector!) -> Bool {
        super.responds(to: aSelector) || originalNavigation?.responds(to: aSelector) == true || originalUI?.responds(to: aSelector) == true
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        if originalNavigation?.responds(to: aSelector) == true { return originalNavigation }
        if originalUI?.responds(to: aSelector) == true { return originalUI }
        return super.forwardingTarget(for: aSelector)
    }

    private func trusted(_ url: URL?) -> Bool {
        PriceViewPolicy.sameOrigin(url, remote) || PriceViewPolicy.offline(url, expected: offlineURL)
    }

    private func userLink(_ action: WKNavigationAction, url: URL) -> Bool {
        action.navigationType == .linkActivated && action.sourceFrame.isMainFrame &&
        trusted(action.sourceFrame.request.url) && PriceViewPolicy.allowExternal(url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.targetFrame == nil {
            // No privileged popup. If this policy runs before WKUIDelegate, open only the direct user link.
            if userLink(action, url: url) { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
            return
        }
        guard action.targetFrame?.isMainFrame == true else {
            // No iframe navigation is required for the PriceView app.
            decisionHandler(.cancel)
            return
        }
        if trusted(url) {
            if let originalNavigation {
                originalNavigation.webView?(webView, decidePolicyFor: action, decisionHandler: decisionHandler)
            } else { decisionHandler(.cancel) }
        } else {
            if userLink(action, url: url) { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url, userLink(action, url: url) else { return nil }
        // Same-origin links that request a new tab are still external Safari tabs.
        // Scripted popups and subframe links never leave the app automatically.
        UIApplication.shared.open(url)
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        guard response.isForMainFrame, trusted(response.response.url) else { decisionHandler(.cancel); return }
        if let http = response.response as? HTTPURLResponse, http.statusCode >= 400,
           let offlineURL, !PriceViewPolicy.offline(response.response.url, expected: offlineURL) {
            PriceViewState.transportFailure = false
            decisionHandler(.cancel)
            webView.load(URLRequest(url: offlineURL))
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        originalNavigation?.webView?(webView, didFinish: navigation)
        if let path = PriceViewPolicy.pagePath(webView.url, origin: remote) {
            PriceViewState.transportFailure = false
            UserDefaults.standard.set(path, forKey: PriceViewState.lastPathKey)
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        if PriceViewPolicy.isTransportFailure(error) { PriceViewState.transportFailure = true }
        originalNavigation?.webView?(webView, didFail: navigation, withError: error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        if PriceViewPolicy.isTransportFailure(error) { PriceViewState.transportFailure = true }
        originalNavigation?.webView?(webView, didFailProvisionalNavigation: navigation, withError: error)
    }
}
