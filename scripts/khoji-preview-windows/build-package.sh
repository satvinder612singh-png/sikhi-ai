#!/bin/bash
# Makes the private Windows preview. The result holds unpublished research: never commit, publish or host it.
#   KHOJI_PRIVATE_CORPUS_DIR=/path/to/research scripts/khoji-preview-windows/build-package.sh /path/outside/the/repository
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"; out="${1:?Give a folder outside the repository}/Khoji-Preview"
case "$out" in "$root"/*) echo "Choose a folder outside the repository." >&2; exit 1;; esac
test -f "${KHOJI_PRIVATE_CORPUS_DIR:?}/imported-corpus.json"
cd "$root"
# No Firebase or other settings are given to this build, so the preview has no way to reach the live website's data.
env -i PATH="$PATH" HOME="$HOME" CI=1 NEXT_TELEMETRY_DISABLED=1 npm run build
test ! -e "$out" || { echo "$out already exists. Move it away first." >&2; exit 1; }
mkdir -p "$out"
cp -rL .next/standalone "$out/app"; cp -r public "$out/app/"; mkdir -p "$out/app/.next"; cp -r .next/static "$out/app/.next/"; rm -rf "$out/app/data"
# The picture library has one build for each kind of computer: swap this machine's for the two Windows ones.
ver="$(node -p "require('./node_modules/sharp/package.json').version")"; tmp="$(mktemp -d)"
rm -rf "$out"/app/node_modules/@img/sharp-*
for cpu in x64 arm64; do
  (cd "$tmp" && npm pack --silent "@img/sharp-win32-$cpu@$ver" >/dev/null)
  mkdir -p "$out/app/node_modules/@img/sharp-win32-$cpu"; tar -xzf "$tmp/img-sharp-win32-$cpu-$ver.tgz" -C "$out/app/node_modules/@img/sharp-win32-$cpu" --strip-components=1
done
rm -rf "$tmp"
mkdir -p "$out/research"; cp -r "$KHOJI_PRIVATE_CORPUS_DIR"/. "$out/research/"; rm -rf "$out/research/.staging"; chmod -R u+w "$out/research"
cp -r "$here/tools" "$out/"
for f in START-KHOJI-PREVIEW.bat STOP-KHOJI-PREVIEW.bat READ-ME-FIRST.md; do sed 's/\r$//; s/$/\r/' "$here/$f" > "$out/$f"; done
echo "$out"
