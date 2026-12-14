# Keep JS bridge methods intact if minification is enabled
-keepclassmembers class com.examcommunity.app.MainActivity$WebAppBridge {
    @android.webkit.JavascriptInterface <methods>;
}
