# QuRa native wrappers

Run `npm ci` in this directory before syncing Capacitor or building Android. The pinned Capacitor version is **8.7.2**. The `postinstall` script applies a small Android SDK source patch that skips a window-inset JavaScript call when the initial WebView document has no root element yet. Later inset updates and error reporting remain active. No game JavaScript, CSS or assets are patched.

`node patch-capacitor-android.mjs --check` verifies the patch without writing. Applying it again is safe. The script refuses an unreviewed SDK version or changed source snippet instead of silently applying a partial patch. Do not remove lifecycle scripts with `npm ci --ignore-scripts`; if that option is necessary, run `node patch-capacitor-android.mjs` explicitly before Gradle.

Run `node patch-capacitor-android.test.mjs` for the isolated patch safety checks. They use a temporary fixture, verify early-null and fully-loaded DOM behavior, and leave the installed SDK untouched.

See [RELEASE_ANDROID.md](RELEASE_ANDROID.md) for SDK requirements, build commands, signing limits and actual Android test evidence. The wrapper source includes no production signing keys. The game web directory must be built with a relative base and copied with `prepare-web.mjs` before `npx cap sync`.

For a future owner-signed iOS archive, follow [PUBLISH_IOS.md](PUBLISH_IOS.md). The test project omits asset-catalog compilation; `prepare-ios-store.mjs --icon /absolute/path/to/StoreKit/icons/qura-apple-1024.png` restores it and installs the opaque master in a publisher checkout. Run this only after Capacitor sync. The guarded command changes sources only, and `--check` verifies preparation without writes. Existing test apps remain unchanged and are not App Store archives.
