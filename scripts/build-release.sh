#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
VERSION="$(node -p "require('./package.json').version")"
if ! grep -Fq "export const ENGINE_VERSION = '$VERSION';" lib/version.js; then
  echo "Error: package version $VERSION and engine version are not synchronized." >&2
  exit 1
fi
RUNNER="$(command -v grun || true)"
if [[ -z "$RUNNER" ]]; then
  echo "Error: grun is required to verify the Android ARM64 engine." >&2
  exit 1
fi
ENGINE_OUTPUT="$("$RUNNER" "$ROOT/bin/opencode.bin" --version 2>&1 || true)"
if [[ "$ENGINE_OUTPUT" != *"v$VERSION"* ]]; then
  echo "Error: bundled engine does not report v$VERSION." >&2
  printf '%s\n' "$ENGINE_OUTPUT" >&2
  exit 1
fi

mkdir -p dist
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
npm pack --pack-destination "$TMP_DIR" >/dev/null
PACKAGE="$(find "$TMP_DIR" -maxdepth 1 -type f -name '*.tgz' -print -quit)"
if [[ -z "$PACKAGE" ]]; then
  echo "Error: npm pack did not produce a tarball." >&2
  exit 1
fi
OUT="dist/nyxur-opencode-${VERSION}.tgz"
cp "$PACKAGE" "$OUT"
(
  cd dist
  sha256sum "$(basename "$OUT")" > SHA256SUMS
)
printf 'Release bundle: %s\nChecksum: %s\n' "$ROOT/$OUT" "$ROOT/dist/SHA256SUMS"
