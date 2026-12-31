# QuRa. Sniper 0.5.0 — native test prototypes

These are offline test packages and editable native projects. They use the same current game build as the browser version. Local dollars, XP, equipment and settings are stored by each app on that device. Browser and app progress are separate; no account or cross-device sync is claimed.

## Rebuild the current game

Use Node 22.12 or newer. From the game source:

```sh
npm ci
npm test
npm run build -- --base=./
cd release-native
npm ci
node prepare-web.mjs --web-dir ../dist
npx cap sync
```

`prepare-web.mjs` rejects an older game version and root-absolute asset paths. `www` contains the complete game, models, textures, fonts and music; the wrappers never depend on the public website. Use `tools/build-native-prototypes.sh /absolute/path/to/current/dist` to repeat the copy/sync step. Generated `www`, caches, binaries and signing files stay outside Git.

Pinned tools: Capacitor 8.7.2, Electron 45.8.3, Electron Packager 20.3.1. Capacitor 8 is selected because this Mac has Xcode 26.6. The current Capacitor 9 line requires a newer Xcode. These projects do not add advertising, analytics, payments, remote update code or account services.

## Android

The editable Gradle project is `release-native/android`, app ID `com.qura.sniper`. The game runs in a packaged WebView with portrait and landscape rotation. See [the Android release report](release-native/RELEASE_ANDROID.md) for tool paths and the actual APK/AAB outcome. A debug APK can be installed for testing. A release AAB without a publisher signature is a build artifact, not a Play Store submission or an installable APK. Preserve the final publisher keystore privately before any store release.

## iOS / iPadOS

The editable Xcode project is `release-native/ios/App/App.xcodeproj`. It includes the Capacitor Swift Package Manager integration, portrait and landscape support, localized app metadata and an original QuRa icon. Minimum supported iOS/iPadOS is 15.4, matching the web APIs used by the game. No owner signing identity has been selected. The test wrapper uses a programmatic Capacitor scene and ordinary bundled PNG icons, avoiding a dependency on newer Interface Builder/asset-catalog simulator components. The editable AppIcon catalog is retained for a later publisher build.

On this Mac, use an environment override rather than changing the user's selected Xcode:

```sh
cd release-native
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer \
  xcodebuild -project ios/App/App.xcodeproj -target App \
  -configuration Debug -sdk iphoneos ARCHS=arm64 ONLY_ACTIVE_ARCH=NO \
  SYMROOT=artifacts/ios-device-products OBJROOT=artifacts/ios-device-intermediates \
  CODE_SIGNING_ALLOWED=NO -jobs 1 build
```

The generated unsigned device `.app` is an actual ARM64 iOS build, but it cannot be installed on a physical iPhone without owner provisioning/signing. It is not a signed IPA. A separately compiled simulator `.app` is only for Simulator. To test on an owner's device, open the project in Xcode, connect the device and choose the owner's development team in Signing & Capabilities. To distribute through TestFlight/App Store, first follow [publisher source preparation](release-native/PUBLISH_IOS.md): restore asset-catalog compilation and replace its master with the additional opaque StoreKit Apple icon using `prepare-ios-store.mjs`. The script is guarded, idempotent and tested on isolated copies; it does not build, sign or change existing apps. Archive the prepared source using the owner's Apple Developer identity, a complete supported Xcode installation and provisioning profile. No certificate, team, App Store archive, store review or device compatibility is assumed.

## Windows PC and Mac

```sh
cd release-native
npm run pack:mac
npm run pack:windows
```

The scripts package the local `www` build using official Electron runtimes. Mac targets Apple Silicon; Windows targets x64. `QURA_NATIVE_OUT` and `QURA_ELECTRON_CACHE` can point at writable artifact/cache directories. Windows output is a portable application directory: keep `QuRa-Sniper.exe` beside its resources and DLLs. Mac output is a `.app` directory. ZIP the whole directory/app when sharing; do not copy just the executable.

Desktop security: the renderer has Node integration disabled, context isolation and sandboxing enabled, and no privileged preload/IPC bridge. A custom secure `qura://app/` protocol serves only files inside the bundled game. File traversal, external navigation, popups and permission requests are rejected, except full screen requested by the bundled game itself. The app does not load a remote game page. Persistence uses the app's normal local browser data directory.

Mac test builds may use an ad-hoc local signature. This is not Developer ID signing or notarization. Windows packages are not publisher-signed. Do not describe a structurally inspected Windows bundle as tested on real Windows hardware. Current platform build/run evidence is recorded separately in `qa/v050/native-packaging.json` and the Android report.

## Sources and verification

- [Capacitor 8 environment requirements](https://capacitorjs.com/docs/v8/getting-started/environment-setup)
- [Capacitor installation and synchronization](https://capacitorjs.com/docs/v8/getting-started)
- [Electron security recommendations](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron context isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation)

Physical-device FPS, thermal behavior, multi-touch and interruption testing remain distinct from packaging and simulator checks. Store publication is not performed by these scripts.
