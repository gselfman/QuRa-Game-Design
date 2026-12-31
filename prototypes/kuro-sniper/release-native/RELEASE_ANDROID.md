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

The actual APK loaded `assets/index-LU0uJVD_.js` with SHA-256 `f91bb9d083624a9037d8a6e6af2bfebcdcde090894c5b714a62b658c51f3f7bc`. All **199** approved game files were verified byte-for-byte in APK and AAB; the native wrapper also contains its three expected bridge/build-metadata files. The APK signature v2 and unsigned AAB were verified. Version is 0.5.0, code 500, package com.qura.sniper.

The ordinary UI path used actual home → native sensor rotation → Shop → Back → Choose level 2 → ADS → Fire. Touches were trusted CDP input on visible buttons; no game QA flags or hooks were used. The live shop CSS resolves the wood image to `https://localhost/assets/materials/wood-color.webp`, returns **200 / image/webp / 329,900 bytes**, has no /assets/assets segment, and appears in both rendered shop background layers. Five unmodified native PNGs show home, shop, L2 world, L2 scope and the successful shot. All are from this exact LU0 APK on Host/Metal.

At the actual **776×342 CSS** viewport, aim is 58×58, fire 77×77, breath 61×61, pause 44×44 CSS pixels; all are inside the viewport. The 2x reticle has zero numerical MIL tick labels, so the former stacked center labels are gone. The enlarged hen, target and wooden scene are visible inside the lens. Scene RGB standard deviation is 35.522/28.736/22.784; separate hen/wood samples are in lens-pixel-stats.json. Instruments no longer cover pulse. Raw geometry still records a 7.25px background-card intersection for timing/vitals and a 17.40625px generic score/clock bounding-box intersection; the screenshot text remains readable. We do not claim zero intersections of every container.

The trusted L2 shot reduced ammo **18→17**, solved **1/1**, and awarded **13 points, +12 XP, +$15**. Native safe-area TypeErrors and fatal exceptions are **0**. The pinned Capacitor 8.7.2 DOM guard passed seven isolated checks and was found in the actual classes4.dex. Four inset variables exist as 0px after full load.

The official ARM64 Android API 35 Emulator used HVF, 2 cores, 1536 MB and Google WebView 124.0.6367.219. GPU warnings were preserved:42 Chromium framebuffer entries plus 42 Capacitor console copies, and 1 enum entry plus 1 console copy (84 + 2 messages). Only app PID 2584 was logged. The Host/Metal backend warns about GLES3.1 requirements versus its deprecated macOS hardware OpenGL3.0 translator. Prior CA9 SwiftShader staging evidence remains separate: it eventually passed a very slow L1 shot and still had framebuffer warnings. Therefore the warning cause is not certified as Metal-only. This is a functional emulator smoke, not a physical-device or FPS/audio benchmark.

The emulator exited, its dedicated adb devices list was empty, and server 5039 was stopped. Its temporary console token was removed after metadata checks, without reading its contents. No lasting user Android profile changes remain. Canonical packages/reports/PNGs are in /private/tmp; Documents copies are handoff copies and must not be used as archive/upload sources.


- APK: 61613165 bytes; SHA-256 `53d37294d8c2ff1cfd176ada93cfb394443d8a4061c178784da5e0a7b892192a`.
- Unsigned AAB: 58636908 bytes; SHA-256 `3b3bb52c300c250daf5cda53b0d525225ed96bc704e915bd6779b5c7fe74fa77`.

The final cached Gradle build succeeded in 15s: 65 tasks executed, 146 up-to-date. Canonical output is `/private/tmp/qura-v05-android-LU0-resident`; QA is `/private/tmp/qura-v05-android-qa-LU0`; native StoreKit images are `/private/tmp/qura-v05-store-resident/graphics/native-android`. Run `node patch-capacitor-android.test.mjs` for the SDK guard safety checks. No production signing key or store account is included.
