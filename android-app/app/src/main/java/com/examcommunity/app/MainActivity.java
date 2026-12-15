package com.examcommunity.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {

    private static final String START_URL = "https://the-exam-six.vercel.app/";
    private static final String TOPIC = "all";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private static final int REQ_FILE = 1001;

    public class WebBridge {
        @JavascriptInterface
        public void showNotification(String id, String title, String body, String link) {
            if (id == null || id.trim().isEmpty()) return;
            SharedPreferences prefs = getSharedPreferences("app", Context.MODE_PRIVATE);
            String lastId = prefs.getString("last_notified_id", "");
            if (id.equals(lastId)) return;
            prefs.edit().putString("last_notified_id", id).apply();
            PushService.show(
                    getApplicationContext(),
                    (title == null || title.trim().isEmpty()) ? "EXAM COMMUNITY" : title,
                    body == null ? "" : body,
                    link == null ? "" : link
            );
        }

        @JavascriptInterface
        public void saveSupabaseConfig(String url, String anonKey) {
            if (url == null || url.trim().isEmpty() || anonKey == null || anonKey.trim().isEmpty()) return;
            getSharedPreferences("app", Context.MODE_PRIVATE)
                    .edit()
                    .putString("supabase_url", url.trim().replaceAll("/+$", ""))
                    .putString("supabase_key", anonKey.trim())
                    .apply();
            NotificationSyncService.schedule(getApplicationContext());
        }

        @JavascriptInterface
        public String getAppVersion() {
            return "1.2";
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0D0102);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0D0102);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        CookieManager.getInstance().setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " ExamCommunityApp/1.2");
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        web.addJavascriptInterface(new WebBridge(), "AndroidBridge");

        web.setWebViewClient(new WebViewClient() {
            private boolean internal(Uri u) {
                String h = u.getHost();
                return h != null && (h.equals("the-exam-six.vercel.app") || h.endsWith(".vercel.app"));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (internal(u)) return false;
                openOutside(u);
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if (internal(u)) return false;
                openOutside(u);
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                             FileChooserParams params) {
                fileCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        web.setDownloadListener((url, ua, contentDisposition, mimeType, len) -> openOutside(Uri.parse(url)));

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
        }

        FirebaseMessaging.getInstance().subscribeToTopic(TOPIC);
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (task.isSuccessful() && task.getResult() != null) {
                getSharedPreferences("app", MODE_PRIVATE)
                        .edit()
                        .putString("fcm_token", task.getResult())
                        .apply();
            }
        });
        NotificationSyncService.schedule(getApplicationContext());

        if (state != null) {
            web.restoreState(state);
        } else {
            web.loadUrl(START_URL);
        }

        handleNotificationIntent(getIntent());
    }

    private void openOutside(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception ignored) {
        }
    }

    private void handleNotificationIntent(Intent i) {
        if (i != null && i.getBooleanExtra("open_home", false) && web != null) {
            web.loadUrl(START_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleNotificationIntent(intent);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE) {
            if (fileCallback != null) {
                Uri[] result = null;
                if (res == RESULT_OK && data != null) {
                    result = WebChromeClient.FileChooserParams.parseResult(res, data);
                }
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}