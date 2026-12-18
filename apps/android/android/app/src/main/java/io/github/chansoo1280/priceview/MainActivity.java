package io.github.chansoo1280.priceview;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    /** How long the "press again" window stays open (android-e2e-plan 1-4, same as the web). */
    private static final long EXIT_WINDOW_MS = 2000;
    private static final String PREFS = "priceview";
    private static final String KEY_LAST_PATH = "lastPath";

    private SharedPreferences prefs;
    private OnBackPressedCallback offlineBack;
    private long lastBackPress;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PlayUpdate.class);
        super.onCreate(savedInstanceState);
        // Edge-to-edge on every API level (forced from targetSdk 35). The web is light-only,
        // so both bars keep dark icons even in dark mode; the web paints behind them
        // (SystemBars "css" insets, android-e2e-plan 1-3).
        EdgeToEdge.enable(
            this,
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            // 3-button navigation keeps a light translucent scrim so its icons stay readable.
            SystemBarStyle.light(Color.argb(0xE6, 0xFF, 0xFF, 0xFF), Color.argb(0x80, 0x1B, 0x1B, 0x1B))
        );

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        setUpOfflinePage();
    }

    /**
     * The bundled offline page (server.errorPath) runs at the app's local origin, not the site's,
     * so it can't read the site's localStorage and Capacitor doesn't inject its bridge there
     * (android-native-e2e-plan, N-33 and N-34). The app fills both gaps natively:
     * - it remembers the site path on every navigation (client-side ones included) and hands it
     *   to the offline page as window.PriceViewApp.lastPath(), so a retry returns to that screen;
     * - on the offline page it handles back itself: the first press shows the page's toast, a
     *   second press within 2s closes the app.
     */
    private void setUpOfflinePage() {
        final Bridge bridge = getBridge();
        final WebView webView = bridge.getWebView();

        bridge.setWebViewClient(
            new BridgeWebViewClient(bridge) {
                /**
                 * The site URL whose load just failed. WebView still adds it to history (after
                 * onPageFinished), and it must not replace the last screen that did load.
                 */
                private String failedUrl;

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    Uri site = Uri.parse(bridge.getServerUrl());
                    boolean trusted = site.getScheme().equals(uri.getScheme())
                        && site.getEncodedAuthority().equals(uri.getEncodedAuthority());
                    if (trusted) return super.shouldOverrideUrlLoading(view, request);
                    if (uri.toString().equals(bridge.getErrorUrl())) return false;
                    if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())
                            && uri.getHost() != null && uri.getUserInfo() == null) {
                        try {
                            startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        } catch (ActivityNotFoundException ignored) {
                            // Never fall back to loading an external URL inside the bridge.
                        }
                    }
                    return true;
                }

                @Override
                public void onPageStarted(WebView view, String url, Bitmap favicon) {
                    super.onPageStarted(view, url, favicon);
                    failedUrl = null;
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    if (request.isForMainFrame()) failedUrl = request.getUrl().toString();
                    super.onReceivedError(view, request, error);
                }

                @Override
                public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                    if (request.isForMainFrame()) failedUrl = request.getUrl().toString();
                    super.onReceivedHttpError(view, request, response);
                }

                /** Every committed navigation, client-side ones (pushState) included. */
                @Override
                public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                    super.doUpdateVisitedHistory(view, url, isReload);
                    updateOfflineBack(url);
                    if (url != null && url.equals(failedUrl)) failedUrl = null;
                    else rememberPath(url);
                }
            }
        );
        // Takes effect from the next page load, which is when the offline page can appear.
        webView.addJavascriptInterface(new OfflinePageApi(), "PriceViewApp");

        // Added after the App plugin's callback, so it wins while enabled (offline page only).
        offlineBack = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                long now = SystemClock.elapsedRealtime();
                if (lastBackPress != 0 && now - lastBackPress < EXIT_WINDOW_MS) {
                    finish();
                    return;
                }
                lastBackPress = now;
                webView.evaluateJavascript("window.pvShowExitToast && window.pvShowExitToast()", null);
            }
        };
        getOnBackPressedDispatcher().addCallback(this, offlineBack);
    }

    private boolean isOfflinePage(String url) {
        String errorUrl = getBridge().getErrorUrl();
        return url != null && errorUrl != null && url.equals(errorUrl);
    }

    private void updateOfflineBack(String url) {
        boolean offline = isOfflinePage(url);
        if (offline != offlineBack.isEnabled()) {
            offlineBack.setEnabled(offline);
            lastBackPress = 0;
        }
    }

    /** Saves the path of a site page; other hosts and the offline page are ignored. */
    private void rememberPath(String url) {
        String server = getBridge().getServerUrl();
        if (url == null || server == null) return;
        Uri page = Uri.parse(url);
        Uri site = Uri.parse(server);
        String scheme = page.getScheme();
        String authority = page.getEncodedAuthority();
        if (scheme == null || authority == null) return;
        if (!scheme.equals(site.getScheme()) || !authority.equals(site.getEncodedAuthority())) return;
        String path = page.getEncodedPath();
        if (path == null || path.isEmpty()) path = "/";
        if (!isSafePath(path)) return;
        prefs.edit().putString(KEY_LAST_PATH, path).apply();
    }

    /** Same rule as offline.html: a same-site absolute path that isn't the offline page. */
    private static boolean isSafePath(String path) {
        return path != null && path.startsWith("/") && !path.startsWith("//") && !path.contains("\\") && !path.startsWith("/offline");
    }

    /** Exposed to pages as window.PriceViewApp; it only reveals which screen was last open. */
    private class OfflinePageApi {

        /** The last site path shown in the app, or "/" when there is none. */
        @JavascriptInterface
        public String lastPath() {
            String path = prefs.getString(KEY_LAST_PATH, "/");
            return isSafePath(path) ? path : "/";
        }
    }
}
