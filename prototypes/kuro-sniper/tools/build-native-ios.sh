#!/usr/bin/env bash
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
native_dir="$project_dir/release-native"
web_dir="${1:-$project_dir/dist}"
target="${2:-device}"
if [ "$target" = simulator ]; then sdk=iphonesimulator; else sdk=iphoneos; fi
build_dir="${QURA_IOS_BUILD_DIR:-$native_dir/artifacts/ios-$target}"
cd "$native_dir"
npm ci
node prepare-web.mjs --web-dir "$web_dir"
npx cap sync ios
export DEVELOPER_DIR="${QURA_XCODE_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcodebuild -project ios/App/App.xcodeproj -target App -configuration Debug \
  -sdk "$sdk" ARCHS=arm64 ONLY_ACTIVE_ARCH=NO \
  SYMROOT="$build_dir/products" OBJROOT="$build_dir/intermediates" \
  CODE_SIGNING_ALLOWED=NO -jobs 1 build
printf '%s\n' "Unsigned $target app: $build_dir/products/Debug-$sdk/App.app"
