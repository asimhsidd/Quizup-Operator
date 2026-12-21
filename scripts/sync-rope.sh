#!/usr/bin/env bash
# Copies the game's rope scene (and the pictures it imports) into src/vendor/rope, so Economy →
# Pullers previews a puller on the very rope players see. Run after the rope changes in the app.
set -euo pipefail
APP="${APP:-$(cd "$(dirname "$0")/../../app" && pwd)}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/src/vendor/rope"
mkdir -p "$OUT/tug"
cp "$APP/frontend/src/pages/room/rope/tugScene.js" "$OUT/tugScene.js"
sed -i "s#'../../../assets/tug/#'./tug/#" "$OUT/tugScene.js"
sed -i "1i // COPIED from the game (app/frontend/src/pages/room/rope/tugScene.js) by scripts/sync-rope.sh: edit it there, then sync." "$OUT/tugScene.js"
for f in blue-brown blue-light pink-deep pink-tan; do cp "$APP/frontend/src/assets/tug/$f.webp" "$OUT/tug/"; done
echo "synced from $APP"
