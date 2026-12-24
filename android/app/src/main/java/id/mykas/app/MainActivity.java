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
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.reflect.Method;
import java.util.List;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureMyKasSystemBarsAndWebView();
        createMyKasNotificationChannels();
        tagNativePushReadiness();
    }

    @Override
    public void onStart() {
        super.onStart();
        configureMyKasSystemBarsAndWebView();
        tagNativePushReadiness();
    }

    @Override
    public void onResume() {
        super.onResume();
        configureMyKasSystemBarsAndWebView();
    }

    private void configureMyKasSystemBarsAndWebView() {
        try {
            Window window = getWindow();
            if (window != null) {
                WindowCompat.setDecorFitsSystemWindows(window, true);
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.clearFlags(
                    WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS |
                    WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION
                );
                window.setStatusBarColor(Color.parseColor("#730217"));
                window.setNavigationBarColor(Color.WHITE);

                WindowInsetsControllerCompat insetsController =
                    WindowCompat.getInsetsController(window, window.getDecorView());
                if (insetsController != null) {
                    insetsController.setAppearanceLightStatusBars(false);
                    insetsController.setAppearanceLightNavigationBars(true);
                }
            }

            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                webView.setVerticalScrollBarEnabled(false);
                webView.setHorizontalScrollBarEnabled(false);
                webView.setScrollbarFadingEnabled(true);
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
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
