# EXAM COMMUNITY - Android build notes

- The app is a WebView shell around https://the-exam-six.vercel.app/ , so site content updates without a new APK.
- A new APK is only needed for app-level changes (icon, version, permissions, code).
- Push to `main` -> "Build Android APK" runs -> the APK is attached to the `apk-latest` release and to the run's artifacts.
- Signing: the release keystore lives in the repository secrets `KS_B64` (base64 of the .p12) and `KS_PASS`. Keep the same key, otherwise installed apps must be uninstalled before updating.
- Current version: 1.4 (versionCode 5).
