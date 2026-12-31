# iOS / iPadOS publisher preparation

The shipped `.app` files are test prototypes. The device build is unsigned; the simulator build cannot be installed on a physical device. Neither is an App Store archive or a signed IPA.

The test Xcode template deliberately omits `Assets.xcassets` from the Resources build phase and uses ordinary PNG launcher icons. This allowed testing without downloading the newer asset-compiler platform components. A publisher build must restore asset-catalog compilation and use the separate opaque Apple master. Merely signing the existing Debug `.app` does not perform that preparation.

## Prepare a release checkout

Use the complete source package, Node 22.12+, a supported Xcode installation and its matching iOS platform components. Keep the owner's Apple Developer Team, provisioning, certificates and account credentials private. This source command does not create any of them.

After copying the intended relative web build and synchronizing Capacitor, run from `release-native`:

```sh
npm ci
node prepare-web.mjs --web-dir /absolute/path/to/the/intended/game/dist
npx cap sync ios
node prepare-ios-store.mjs --icon "/absolute/path/to/StoreKit/icons/qura-apple-1024.png"
node prepare-ios-store.mjs --icon "/absolute/path/to/StoreKit/icons/qura-apple-1024.png" --check
```

`prepare-ios-store.mjs` changes publisher **sources only**. It validates a 1024×1024, 8-bit RGB PNG without alpha or transparency metadata, checks PNG checksums and pixel payload, then:

1. Copies the additional opaque master to `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png`.
2. Restores the existing `Assets.xcassets` entry in the exact pinned App Resources build phase and selects `AppIcon` in both target configurations.
3. Removes the four loose prototype icon resource entries and the manual icon dictionaries from `Info.plist`, so the compiled asset catalog supplies the icon metadata without conflicting copied files. The programmatic scene and launch configuration remain intact.

The command is idempotent and refuses unexpected project IDs, catalog layouts, icon settings or invalid input before writing. `--check` is read-only. An optional `--native-dir /absolute/path/to/release-native` selects an explicit checkout when invoking the script from elsewhere. Review these source changes before archiving; rerun the check after any subsequent project regeneration.

The original canonical game icons, StoreKit master and previously built applications are not modified by the script. Its isolated safety checks run with:

```sh
node prepare-ios-store.test.mjs "/absolute/path/to/StoreKit/icons/qura-apple-1024.png"
```

## Build the owner's archive in Xcode

Open `ios/App/App.xcodeproj`. In target **App**, confirm App Icons Source is `AppIcon`, `Assets.xcassets` is present once in Copy Bundle Resources, and the four loose prototype icon PNGs are absent from that phase. Inspect the 1024 master in the catalog. Resolve any missing Xcode platform/asset-compiler component before continuing; the publisher path intentionally does not bypass the asset compiler.

Select the owner's Team in Signing & Capabilities, verify `com.qura.sniper` against the registered App ID and choose an iOS device archive destination. Use **Product → Archive** with the Release configuration. In Organizer, validate the resulting archive, then use the appropriate App Store Connect distribution flow with the owner's signing/provisioning. Resolve icon, signing and upload validation errors there. Check the compiled archive's icon and generated icon metadata; an unsigned Debug build is not a substitute.

StoreKit contains real native Simulator home screenshots at 1206×2622, 1320×2868 and 2048×2732 (iPad Air13), plus an opaque Apple icon. These are preparation assets. Physical-device testing, current store metadata/privacy/age-rating forms, owner review, signing and moderation still remain. No archive, IPA, TestFlight upload or store approval is claimed by this document or command.

Apple documents [asset-catalog app icons](https://developer.apple.com/documentation/xcode/configuring-your-app-icon), [distribution through Xcode](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases) and [accepted screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications).
