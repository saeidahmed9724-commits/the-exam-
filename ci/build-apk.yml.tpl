name: Build Android APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]
    paths:
      - 'android-app/**'
      - '.github/workflows/build-apk.yml'

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v5

      - name: Set up JDK 17
        uses: actions/setup-java@v5
        with:
          distribution: 'temurin'
          java-version: '17'

      # The runner image already ships the Android SDK.
      - name: Use the preinstalled Android SDK
        run: |
          set -e
          SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "ANDROID_HOME=$SDK" >> "$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=$SDK" >> "$GITHUB_ENV"
          yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --licenses > /dev/null || true
          "$SDK/cmdline-tools/latest/bin/sdkmanager" "platforms;android-34" "build-tools;34.0.0" > /dev/null || true

      # Permanent release signing key, kept only as a repository secret.
      - name: Restore release keystore
        env:
          KS_B64: ${{ secrets.KS_B64 }}
        run: |
          set -e
          if [ -z "$KS_B64" ]; then echo "KS_B64 secret missing"; exit 1; fi
          echo "$KS_B64" | base64 -d > android-app/app/exam-community-release.jks
          ls -l android-app/app/exam-community-release.jks

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Build signed release APK
        working-directory: android-app
        env:
          KS_PASS: ${{ secrets.KS_PASS }}
        run: gradle assembleRelease --no-daemon

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: EXAM-COMMUNITY-Android-APK
          path: android-app/app/build/outputs/apk/release/app-release.apk

      - name: Publish APK as release asset
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          VERSION=$(grep -m1 'versionName' android-app/app/build.gradle | sed 's/.*"\(.*\)".*/\1/')
          OUT="EXAM-COMMUNITY-v${VERSION}.apk"
          cp android-app/app/build/outputs/apk/release/app-release.apk "$OUT"
          gh release view apk-latest > /dev/null 2>&1 || gh release create apk-latest --title "EXAM COMMUNITY APK (latest)" --notes "Automated build from main."
          gh release upload apk-latest "$OUT" --clobber
          echo "Published $OUT"
