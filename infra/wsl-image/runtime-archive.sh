#!/usr/bin/env bash
# Packs the runtime Studio installs in Halonic's WSL distro (HAL-14644): the
# Linux agent host executable, which carries Node, the engine and srt, as
# bin/halonic-agent-host in the archive the runtime updater takes
# (files/halonic-runtime install), and the updater itself as
# sbin/halonic-runtime, which install puts in place (HAL-15161). Build only:
# nothing is published.
# Usage: runtime-archive.sh <halonic-agent-host> <release> <out-dir>
# Writes <out-dir>/halonic-runtime.tar.gz and <out-dir>/halonic-runtime.json
# ({"version","sha256","size"}), which Studio pins: it checks the SHA-256 on
# Windows before it sends the archive, and the updater checks it again.
# The same executable gives the same bytes: fixed order, times, owners and
# modes, and gzip without a name or time. The version is <release>+ the
# archive's first 12 SHA-256 digits (HAL-22101): Studio updates the runtime
# only when the pinned version isn't the distro's, so a build whose runtime
# didn't change keeps its version and the update downloads nothing.
set -euo pipefail
fail() { echo "runtime-archive: $*" >&2; exit 1; }
[ $# -eq 3 ] || fail "usage: runtime-archive.sh <halonic-agent-host> <release> <out-dir>"
exe="$1" release="$2" out="$3"
if [ ! -f "$exe" ] || [ -L "$exe" ]; then fail "not a file: $exe"; fi
# The updater's rule for a version (valid_version in files/halonic-runtime),
# without the build part, which this script adds.
case "$release" in
  "" | .* | *[!0-9A-Za-z._-]*) fail "not a release: $release" ;;
esac
# The version gets 13 more characters ("+" and 12 digits) below.
[ "${#release}" -le 51 ] || fail "the release is longer than 51 characters"

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
install -d -m 0755 "$stage/bin"
install -m 0755 "$exe" "$stage/bin/halonic-agent-host"
install -d -m 0755 "$stage/sbin"
install -m 0755 "$(dirname "$0")/files/halonic-runtime" "$stage/sbin/halonic-runtime"
mkdir -p "$out"
archive="$out/halonic-runtime.tar.gz"
tar --create --format=gnu --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  --mode=go-w,ug-s -C "$stage" bin sbin | gzip -n -9 > "$archive"
sha256="$(sha256sum "$archive" | cut -d' ' -f1)"
version="$release+${sha256:0:12}"
size="$(stat -c %s "$archive")"
printf '{"version":"%s","sha256":"%s","size":%s}\n' "$version" "$sha256" "$size" > "$out/halonic-runtime.json"
echo "packed $version ($size bytes, sha256 $sha256)"
