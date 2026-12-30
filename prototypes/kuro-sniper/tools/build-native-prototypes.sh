#!/usr/bin/env bash
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
native_dir="$project_dir/release-native"
web_dir="${1:-$project_dir/dist}"
cd "$native_dir"
npm ci
node prepare-web.mjs --web-dir "$web_dir"
npx cap sync
printf '%s\n' 'Offline web copied and native projects synchronized. See RELEASE_NATIVE.md for platform builds.'
