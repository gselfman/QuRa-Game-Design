#!/usr/bin/env bash
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
web_dir="${1:-$project_dir/dist}"
target="${2:-mac}"
cd "$project_dir/release-native"
npm ci
node prepare-web.mjs --web-dir "$web_dir"
if [ "$target" = windows ]; then
  npm run pack:windows
else
  npm run pack:mac
fi
