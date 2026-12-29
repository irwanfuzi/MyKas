package id.mykas.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    private boolean webViewBridgeConfigured = false;
    private boolean insetsMeasured = false;
    private float lastTopInsetDp = 0f;
    private float lastBottomInsetDp = 0f;
    private String lastStatusBarHex = "#730217";
    private boolean lastDarkTheme = false;

    private static final String SYSTEM_BAR_OBSERVER_JS =
        "(function(){" +
        "if(window.__mykasBarObserverAttached){" +
        "if(typeof window.__mykasSyncBars==='function') window.__mykasSyncBars();" +
        "return;}" +
        "window.__mykasBarObserverAttached=true;" +
        "var sync=function(){" +
        "try{" +
        "if(!window.MyKasNative||typeof window.MyKasNative.syncSystemBars!=='function') return;" +
        "var m=document.querySelector('meta[name=\"theme-color\"]');" +
        "var c=(m&&m.getAttribute('content'))||'#730217';" +
        "var dark=document.documentElement.classList.contains('dark')||document.documentElement.dataset.theme==='dark';" +
        "window.MyKasNative.syncSystemBars(c,Boolean(dark));" +
        "}catch(e){}" +
        "};" +
        "window.__mykasSyncBars=sync;" +
        "sync();" +
        "var obs=new MutationObserver(sync);" +
        "var meta=document.querySelector('meta[name=\"theme-color\"]');" +
        "if(meta) obs.observe(meta,{attributes:true,attributeFilter:['content']});" +
        "obs.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme']});" +
        "})();";

    private final class MyKasSystemBarBridge {
        @JavascriptInterface
        public void syncSystemBars(final String statusHex, final boolean darkTheme) {
            runOnUiThread(() -> applySystemBars(statusHex, darkTheme));
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemBars(lastStatusBarHex, lastDarkTheme);
        setupEdgeToEdgeInsets();
        configureWebViewAndBridge();
        registerNativeBackHandler();
        createMyKasNotificationChannels();
        tagNativePushReadiness();
    }

    @Override
    public void load() {
        configureWebViewAndBridge();
        tagNativePushReadiness();
        super.load();
    }

    @Override
    public void onStart() {
        super.onStart();
        configureWebViewAndBridge();
        applySystemBars(lastStatusBarHex, lastDarkTheme);
        tagNativePushReadiness();
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBars(lastStatusBarHex, lastDarkTheme);
        injectSafeAreaInsetsToWebView();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().evaluateJavascript(SYSTEM_BAR_OBSERVER_JS, null);
        }
    }

    private void setupEdgeToEdgeInsets() {
        try {
            Window window = getWindow();
            if (window == null) return;
            View contentView = window.findViewById(android.R.id.content);
            if (contentView == null) return;

            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets topBarInsets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets navBarInsets = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars());
                Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());

                float density = getResources().getDisplayMetrics().density;
                if (density <= 0f) density = 1f;

                boolean imeVisible = imeInsets.bottom > navBarInsets.bottom;
                int contentBottomPadding = imeVisible ? imeInsets.bottom : 0;
                if (view.getPaddingBottom() != contentBottomPadding || view.getPaddingTop() != 0) {
                    view.setPadding(0, 0, 0, contentBottomPadding);
                }

                lastTopInsetDp = topBarInsets.top / density;
                lastBottomInsetDp = imeVisible ? 0f : (navBarInsets.bottom / density);
                insetsMeasured = true;

                injectSafeAreaInsetsToWebView();
                return WindowInsetsCompat.CONSUMED;
            });

            ViewCompat.requestApplyInsets(contentView);
        } catch (Throwable ignored) {}
    }

    private float getFallbackStatusBarDp() {
        try {
            int resId = getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (resId > 0) {
                float density = getResources().getDisplayMetrics().density;
                if (density <= 0f) density = 1f;
                return getResources().getDimensionPixelSize(resId) / density;
            }
        } catch (Throwable ignored) {}
        return 0f;
    }

    private void injectSafeAreaInsetsToWebView() {
        try {
            if (this.bridge == null || this.bridge.getWebView() == null) return;
            float topDp = insetsMeasured ? lastTopInsetDp : getFallbackStatusBarDp();
            float bottomDp = insetsMeasured ? lastBottomInsetDp : 0f;
            String js = String.format(
                Locale.US,
                "(function(){try{var r=document.documentElement;if(!r)return;r.style.setProperty('--sat','%.2fpx');r.style.setProperty('--sab','%.2fpx');}catch(e){}})();",
                topDp,
                bottomDp
            );
            this.bridge.getWebView().evaluateJavascript(js, null);
        } catch (Throwable ignored) {}
    }

    private void registerNativeBackHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    WebView webView = bridge.getWebView();
                    webView.evaluateJavascript(
                        "(function(){try{return typeof window.__mykasHandleNativeBack==='function'?Boolean(window.__mykasHandleNativeBack()):false;}catch(e){return false;}})();",
                        result -> {
                            if (!"true".equals(result)) {
                                moveTaskToBack(true);
                            }
                        }
                    );
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }

    private void configureWebViewAndBridge() {
        try {
            if (this.bridge == null || this.bridge.getWebView() == null) return;
            WebView webView = this.bridge.getWebView();
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            webView.setScrollbarFadingEnabled(true);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

            WebSettings settings = webView.getSettings();
            settings.setTextZoom(100);

            if (!webViewBridgeConfigured) {
                webViewBridgeConfigured = true;
                webView.addJavascriptInterface(new MyKasSystemBarBridge(), "MyKasNative");
                this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(
                        WebView view,
                        WebResourceRequest request
                    ) {
                        WebResourceResponse localAsset = tryServeBundledAsset(request);
                        if (localAsset != null) {
                            return localAsset;
                        }
                        return super.shouldInterceptRequest(view, request);
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        super.onPageFinished(view, url);
                        injectSafeAreaInsetsToWebView();
                        view.evaluateJavascript(SYSTEM_BAR_OBSERVER_JS, null);
                    }
                });
            }
        } catch (Throwable ignored) {}
    }

    private WebResourceResponse tryServeBundledAsset(WebResourceRequest request) {
        if (request == null) return null;
        String method = request.getMethod();
        if (method != null && !"GET".equalsIgnoreCase(method)) return null;

        Uri uri = request.getUrl();
        if (uri == null) return null;

        String host = uri.getHost();
        if (host == null || !(
            "mykas.pages.dev".equalsIgnoreCase(host) ||
            host.toLowerCase(Locale.ROOT).endsWith(".mykas.pages.dev") ||
            "localhost".equalsIgnoreCase(host)
        )) {
            return null;
        }

        String path = uri.getPath();
        if (path == null || path.contains("..")) return null;
        if (!path.startsWith("/images/mykas/") && !path.startsWith("/sounds/")) {
            return null;
        }

        String assetPath = "public" + path;
        try {
            InputStream stream = getAssets().open(assetPath);
            String mimeType = resolveAssetMimeType(path);
            String encoding = "image/svg+xml".equals(mimeType) ? "UTF-8" : null;

            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "public, max-age=31536000, immutable");
            headers.put("Access-Control-Allow-Origin", "*");

            return new WebResourceResponse(mimeType, encoding, 200, "OK", headers, stream);
        } catch (IOException ignored) {
            // Aset baru belum ada di dalam APK lama -> lanjutkan ke jaringan / Service Worker
            return null;
        }
    }

    private String resolveAssetMimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        return "application/octet-stream";
    }

    private void applySystemBars(String statusHex, boolean darkTheme) {
        try {
            int parsedStatusColor;
            try {
                String cleanHex = (statusHex != null && !statusHex.trim().isEmpty())
                    ? statusHex.trim()
                    : "#730217";
                parsedStatusColor = Color.parseColor(cleanHex);
                lastStatusBarHex = cleanHex;
            } catch (IllegalArgumentException ignored) {
                parsedStatusColor = Color.parseColor("#730217");
                lastStatusBarHex = "#730217";
            }
            lastDarkTheme = darkTheme;

            int r = Color.red(parsedStatusColor);
            int g = Color.green(parsedStatusColor);
            int b = Color.blue(parsedStatusColor);
            double luminance = (0.299 * r) + (0.587 * g) + (0.114 * b);
            boolean useLightStatusBarIcons = luminance > 186.0;
            boolean useLightNavBarIcons = !darkTheme;

            Window window = getWindow();
            if (window != null) {
                // Edge-to-Edge penuh agar latar belakang status bar digambar oleh tiap halaman & ikut meluncur saat transisi
                WindowCompat.setDecorFitsSystemWindows(window, false);
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.clearFlags(
                    WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS |
                    WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION
                );
                window.setStatusBarColor(Color.TRANSPARENT);
                window.setNavigationBarColor(Color.TRANSPARENT);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    WindowManager.LayoutParams lp = window.getAttributes();
                    lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                    window.setAttributes(lp);
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.setStatusBarContrastEnforced(false);
                    window.setNavigationBarContrastEnforced(false);
                }

                WindowInsetsControllerCompat insetsController =
                    WindowCompat.getInsetsController(window, window.getDecorView());
                if (insetsController != null) {
                    insetsController.setAppearanceLightStatusBars(useLightStatusBarIcons);
                    insetsController.setAppearanceLightNavigationBars(useLightNavBarIcons);
                }
            }
        } catch (Throwable ignored) {}
    }

    private void tagNativePushReadiness() {
        try {
            boolean fcmReady = false;
            try {
                Class<?> firebaseAppClass = Class.forName("com.google.firebase.FirebaseApp");
                Method getAppsMethod = firebaseAppClass.getMethod("getApps", Context.class);
                Object appsObj = getAppsMethod.invoke(null, getApplicationContext());
                if (appsObj instanceof List && !((List<?>) appsObj).isEmpty()) {
                    fcmReady = true;
                }
            } catch (Throwable ignored) {
                fcmReady = false;
            }

            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                WebSettings settings = webView.getSettings();
                String currentUa = settings.getUserAgentString();
                String marker = fcmReady ? "MyKasFcmReady/1" : "MyKasFcmReady/0";
                if (currentUa != null && !currentUa.contains("MyKasFcmReady/")) {
                    settings.setUserAgentString(currentUa + " " + marker);
                }
            }
        } catch (Throwable ignored) {}
    }

    private void createMyKasNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;

        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        String[] legacyIds = new String[] {
            "mykas_budget", "mykas_reminder", "mykas_goals", "mykas_security", "mykas_sync",
            "mykas_budget_v2", "mykas_reminder_v2", "mykas_goals_v2", "mykas_security_v2", "mykas_sync_v2",
            "mykas_budget_v3", "mykas_reminder_v3", "mykas_goals_v3", "mykas_security_v3", "mykas_sync_v3",
            "mykas_budget_v4", "mykas_reminder_v4", "mykas_goals_v4", "mykas_security_v4", "mykas_sync_v4"
        };
        for (String oldId : legacyIds) {
            try {
                manager.deleteNotificationChannel(oldId);
            } catch (Exception ignored) {}
        }

        int soundResId = getResources().getIdentifier("suara_notif_mykas", "raw", getPackageName());
        Uri soundUri = soundResId != 0
            ? Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + soundResId)
            : null;

        AudioAttributes audioAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        registerChannel(
            manager,
            "mykas_budget_v5",
            "Peringatan Anggaran & Wallet",
            "Peringatan anggaran menipis, batas kategori, dan kondisi saldo wallet.",
            NotificationManager.IMPORTANCE_HIGH,
            soundUri,
            audioAttrs
        );

        registerChannel(
            manager,
            "mykas_reminder_v5",
            "Pengingat & Pos Rutin",
            "Pengingat lembut pencatatan harian dan Pos Rutin.",
            NotificationManager.IMPORTANCE_HIGH,
            soundUri,
            audioAttrs
        );

        registerChannel(
            manager,
            "mykas_goals_v5",
            "Target & Wawasan Keuangan",
            "Apresiasi progres target keuangan, wawasan arus kas, dan kilas balik bulanan.",
            NotificationManager.IMPORTANCE_HIGH,
            soundUri,
            audioAttrs
        );

        registerChannel(
            manager,
            "mykas_security_v5",
            "Keamanan Akun",
            "Peringatan login dari perangkat baru dan aktivitas keamanan akun.",
            NotificationManager.IMPORTANCE_HIGH,
            soundUri,
            audioAttrs
        );

        registerChannel(
            manager,
            "mykas_sync_v5",
            "Sinkronisasi Data",
            "Status sinkronisasi data MyKas dengan cloud.",
            NotificationManager.IMPORTANCE_LOW,
            null,
            null
        );
    }

    private void registerChannel(
        NotificationManager manager,
        String id,
        String name,
        String description,
        int importance,
        Uri soundUri,
        AudioAttributes audioAttrs
    ) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.enableVibration(false);
        channel.setVibrationPattern(new long[]{0L});
        if (soundUri != null && audioAttrs != null) {
            channel.setSound(soundUri, audioAttrs);
        } else {
            channel.setSound(null, null);
        }
        manager.createNotificationChannel(channel);
    }
}
