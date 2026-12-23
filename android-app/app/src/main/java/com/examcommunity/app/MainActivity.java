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

import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String START_URL = "https://the-exam-six.vercel.app/";
    private static final String TOPIC = "all";
    private static final String GATE_HEADER = "X-App-Key";
    private static final String APP_VERSION = "1.6";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private static final int REQ_FILE = 1001;

    public class WebBridge {
        @JavascriptInterface
        public void showNotification(String id, String title, String body, String link) {
            if (id == null || id.trim().isEmpty()) return;
            PushService.showOnce(
                    getApplicationContext(), id,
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
            return APP_VERSION;
        }

        // The WebView has no navigator.share, so the site calls this to open
        // Android's own share sheet with the app link.
        @JavascriptInterface
        public void share(String title, String text, String url) {
            String subject = (title == null || title.trim().isEmpty()) ? "EXAM COMMUNITY" : title.trim();
            String body = text == null ? "" : text;
            String link = url == null ? "" : url.trim();
            if (!link.isEmpty()) body = body.isEmpty() ? link : body + "\n" + link;
            final String shareText = body;
            runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_SUBJECT, subject);
                    send.putExtra(Intent.EXTRA_TEXT, shareText);
                    Intent chooser = Intent.createChooser(send, "شارك الابليكشن");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(chooser);
                } catch (Exception ignored) {
                }
            });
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
        s.setUserAgentString(s.getUserAgentString() + " ExamCommunityApp/" + APP_VERSION);
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        web.addJavascriptInterface(new WebBridge(), "AndroidBridge");

        web.setWebViewClient(new WebViewClient() {
            private boolean internal(Uri u) {
                String h = u.getHost();
                return "https".equals(u.getScheme()) && "the-exam-six.vercel.app".equals(h);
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

        PushService.createChannel(this);
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
        }

        PushService.subscribe();
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (task.isSuccessful() && task.getResult() != null) {
                getSharedPreferences("app", MODE_PRIVATE)
                        .edit()
                        .putString("fcm_token", task.getResult())
                        .apply();
            }
        });
        NotificationSyncService.schedule(getApplicationContext());

        if (state != null && web.restoreState(state) != null) {
        } else {
            Map<String, String> headers = new HashMap<>();
            String gateKey = "";
            try {
                gateKey = BuildConfig.APP_GATE_KEY;
            } catch (Throwable ignored) {
            }
            if (gateKey != null && !gateKey.isEmpty()) {
                headers.put(GATE_HEADER, gateKey);
            }
            web.loadUrl(START_URL, headers);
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
        // Keep the current page; tapping a general notification must not reset an exam.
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
