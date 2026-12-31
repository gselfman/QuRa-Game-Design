# QuRa. Sniper — Android test package

Package identifier: `com.qura.sniper`. Version name: `0.5.0`; version code: `500`.

This wrapper bundles the game assets locally. The test APK is intended for direct installation; it is not a Google Play production release. The release AAB is intentionally unsigned and needs the owner's production signing configuration before store delivery. No production key or store account is included.

## Build configuration

- Capacitor Android 8.7.2; Android Gradle Plugin 8.13.0; Gradle 8.14.3.
- Compile and target SDK 36; minimum SDK 24. AGP selected Build Tools 35.0.0 automatically; Build Tools 36.0.0 were used for package verification. Minimum SDK alone does not establish tested device compatibility: rendering also depends on the device GPU and Android System WebView.
- Java source compatibility 21. This build uses the official OpenJDK 21.0.2 ARM archive, isolated under `/private/tmp/qura-native-tools`.
- `fullSensor` activity with portrait and landscape layouts; hardware acceleration enabled; app backup disabled.
- Original QuRa icon, adaptive launcher and splash; native labels in Russian, English, Spanish, Brazilian Portuguese, French, German and Simplified Chinese.
- Gradle heap limited to 768 MB, metaspace 384 MB, one worker, parallel execution disabled. The SDK and Gradle cache are task-local, not system-wide installations.
- The optional environment variable `QURA_ANDROID_DEBUG_KEYSTORE` selects a disposable test key for the debug APK only. The key used for this build has certificate subject `CN=QuRa Prototype Debug`, standard Android debug passwords, and is not included in the source or output package.

## Rebuild

Use Node 22+, JDK 21 and Android SDK 36. Set the SDK path in an untracked `android/local.properties`, or configure Android Studio. The source template's `prepare-web.mjs` accepts an already-built web directory. The web build must use a relative Vite base (`--base=./`), not the GitHub Pages subpath.

```sh
npm ci  # postinstall applies the pinned Capacitor Android DOM guard
node patch-capacitor-android.mjs --check
node prepare-web.mjs --web-dir /absolute/path/to/actual/game/dist
npx cap sync android
cd android
./gradlew --no-daemon --max-workers=1 assembleDebug bundleRelease
```

The debug APK normally appears at `android/app/build/outputs/apk/debug/app-debug.apk`. The unsigned release bundle appears at `android/app/build/outputs/bundle/release/app-release.aab`.

For direct testing on a connected Android device with USB debugging authorized by its owner:

```sh
adb install -r QuRa-Sniper-v0.5.0-debug.apk
```

Player progress remains local to the app's WebView storage; uninstalling the app may remove it. There is no cross-device account synchronization.

## Official references

- [Capacitor 8 requirements](https://capacitorjs.com/docs/v8/updating/8-0)
- [Android command-line tools](https://developer.android.com/studio)
- [Android build from the command line](https://developer.android.com/build/building-cmdline)
- [OpenJDK GPL archive](https://jdk.java.net/archive/)

## Execution evidence

The actual game was compiled with Gradle successfully. The initial build executed 211 tasks in 3m51s. The final SDK guard rebuild completed in 19s (31 tasks executed, 180 up-to-date). No staging HTML remains in the packaged app.

Final web bundle: `assets/index-rZxcU1jb.js`; final stylesheet: `assets/index-6G4qzIu8.css`. All **199 files** from the final relative web candidate were compared byte-for-byte against both APK and AAB contents. ZIP CRC checks passed. The four license/notice files and updated service worker/precache manifest are included. Shared JavaScript snapshot SHA-256: `ebf6f7e56f72691f7ecf5a1c996d0a8c5c9d44637e6bd2c671a53d6e8982ef61`. The six actual latest weapon GLBs matched their exported binaries; their triangle counts are 9,392 / 17,084 / 21,252 / 21,252 / 21,252 / 12,420. Bundled music and local fonts were also verified.

`apksigner verify` passed APK Signature Scheme v2 with the disposable certificate `CN=QuRa Prototype Debug`. The AAB was verified as unsigned. The compiled manifest was checked for package/version, min SDK 24, target SDK 36 and `fullSensor` orientation.

- `QuRa-Sniper-v0.5.0-debug.apk`: 61613165 bytes; SHA-256 `1ace22782431d3229c5b3a1b211a732aa3053af68d7655d5c0c4b9bd1b3ce7c4`.
- `QuRa-Sniper-v0.5.0-unsigned.aab`: 58687316 bytes; SHA-256 `d293e67673c6a1720d8105640666b18a97eae57ec495d9f04bc542da3ff290f9`.

Both packages and `android-build-report.json` are in `output/QuRa-Sniper-v0.5.0/Android`. The final APK was also installed and run in the official ARM64 Android API 35 Google APIs Emulator: 2 cores, 1536 MB RAM, HVF and host/Metal GPU, Google WebView 124.0.6367.219. Ordinary trusted touch input passed home → Start → ADS → Fire, native sensor rotation and level 2 optics → Fire. Both shots reduced ammo from 18 to 17 and completed the target. Native screenshots show the enlarged hen, target and wooden scene inside the level 2 lens. No game QA flags or hooks were used.

The pinned Capacitor 8.7.2 SDK receives an Android window-inset callback before `<html>` exists on some cold starts. `patch-capacitor-android.mjs`, run by `postinstall`, wraps that JavaScript in an IIFE with a DOM guard. Later inset updates and error reporting remain active. The script checks the exact SDK version and source snippet, is idempotent and refuses unexpected SDK changes. Run `node patch-capacitor-android.test.mjs` for seven isolated safety cases. The guard was verified inside the final APK's `classes4.dex`. The three baseline startup safe-area TypeErrors fell to zero in the rebuilt APK; all four CSS inset variables were present after full load.

The emulator run passed functional smoke **with GPU warnings**: 42 Chromium framebuffer warnings and one invalid-enum warning, each duplicated in Capacitor/Console (84 + 2 log messages). Every saved app log line is from the game's PID; no SystemUI logs were counted. No warnings were suppressed. There were zero fatal exceptions. These remaining emulator warnings do not establish physical-device compatibility. Frame rate and subjective audio were not certified, and no physical Android device has been tested. See `qa/v050/android-native/REPORT.md` and `StoreKit/graphics/native-android/provenance.json` for actual evidence. The isolated emulator and dedicated ADB server were shut down after testing.
