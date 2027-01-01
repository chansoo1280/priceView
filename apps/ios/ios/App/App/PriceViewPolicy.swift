import Foundation

// Pure policy methods are shared with the native XCTest target.
enum PriceViewPolicy {
    static func sameOrigin(_ lhs: URL?, _ rhs: URL) -> Bool {
        guard let lhs, lhs.user == nil, lhs.password == nil,
              lhs.scheme?.lowercased() == rhs.scheme?.lowercased(),
              lhs.host?.lowercased() == rhs.host?.lowercased(), lhs.host != nil else { return false }
        func port(_ url: URL) -> Int? {
            url.port ?? ["https": 443, "http": 80][url.scheme?.lowercased() ?? ""]
        }
        return port(lhs) == port(rhs)
    }

    static func pagePath(_ url: URL?, origin: URL) -> String? {
        guard let url, sameOrigin(url, origin),
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
        let raw = components.percentEncodedPath
        let path = raw.isEmpty ? "/" : raw
        // Paths of actual PriceView pages are ASCII slugs, never URLs or encoded slashes.
        guard path.count <= 512, path.range(of: #"^/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]*$"#, options: .regularExpression) != nil,
              !path.hasPrefix("/api/"), path != "/api", !path.hasPrefix("/offline"),
              !path.hasPrefix("/_next"), !path.hasPrefix("/_capacitor") else { return nil }
        // Only the real district comparison route has a meaning-bearing query. Do not
        // persist arbitrary query parameters, duplicates, fragments, or external URLs.
        if path.range(of: #"^/(?:en/|ja/)?items/[0-9]+/districts$"#, options: .regularExpression) != nil,
           let query = components.queryItems, query.count == 1,
           let item = query.first, item.name == "gu", let value = item.value,
           value.count <= 40, value.range(of: #"^[a-z0-9]+(?:-[a-z0-9]+)*$"#, options: .regularExpression) != nil {
            return path + "?gu=" + value
        }
        return path
    }

    static func offline(_ url: URL?, expected: URL?) -> Bool {
        guard let url, let expected else { return false }
        return sameOrigin(url, expected) && url.path == expected.path && url.query == nil && url.fragment == nil
    }

    // A policy cancellation/HTTP error is not a transport outage. Only URL loading network failures
    // enable automatic connection recovery; WebKit frame-interrupted and other domains are excluded.
    static func isTransportFailure(_ error: Error) -> Bool {
        let failure = error as NSError
        guard failure.domain == NSURLErrorDomain else { return false }
        return [NSURLErrorTimedOut, NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost,
                NSURLErrorNetworkConnectionLost, NSURLErrorDNSLookupFailed, NSURLErrorNotConnectedToInternet,
                NSURLErrorInternationalRoamingOff, NSURLErrorDataNotAllowed].contains(failure.code)
    }

    static func allowExternal(_ url: URL) -> Bool {
        guard url.user == nil, url.password == nil else { return false }
        if url.scheme?.lowercased() == "https" { return url.host != nil }
        return url.scheme?.lowercased() == "mailto" && !url.absoluteString.contains("\n") && !url.absoluteString.contains("\r")
    }

    static let preferenceKeys: Set<String> = ["pv.district", "pv.favorites", "pv.marketType", "pv.lang"]
    static func validPreference(_ key: String, _ value: String) -> Bool {
        let slug = #"^[a-z0-9]+(?:-[a-z0-9]+)*$"#
        func validSlug(_ value: String) -> Bool {
            value.count <= 100 && value.range(of: slug, options: .regularExpression) != nil
        }
        switch key {
        case "pv.district": return validSlug(value)
        case "pv.favorites":
            return value.count <= 8192 && (value.isEmpty || value.split(separator: ",", omittingEmptySubsequences: false).allSatisfy { validSlug(String($0)) })
        case "pv.marketType": return ["all", "traditional", "mart"].contains(value)
        case "pv.lang": return ["ko", "en", "ja"].contains(value)
        default: return false
        }
    }
}
