#!/usr/bin/env bash
# Checks a built image: the config files, the packages, the empty runtime
# slot, and that the tools start. Usage: check.sh <halonic-wsl.tar.gz>
# Needs root for the chroot run.
set -euo pipefail
img="${1:?usage: check.sh <halonic-wsl.tar.gz>}"
root="$(mktemp -d)"
canary="$(mktemp -d)"
trap 'rm -rf "$root" "$canary"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
# With extended attributes, so file capabilities (security.capability) show.
extract() { tar -xzf "$1" -C "$2" --numeric-owner --xattrs --xattrs-include='*'; }

extract "$img" "$root"

# Each setting under its own section: "[section]key=value" per line.
conf="$(awk '/^\[/ { s = $0; next } NF && !/^#/ { print s $0 }' "$root/etc/wsl.conf")"
for want in "[interop]enabled=false" "[interop]appendWindowsPath=false" \
            "[automount]enabled=false" "[automount]mountFsTab=false" \
            "[user]default=halonic" "[boot]systemd=false" \
            '[boot]command="install -d -m 0755 -o root -g root /mnt/halonic"'; do
  grep -qxF "$want" <<<"$conf" || fail "wsl.conf lacks '$want'"
done

# No setuid or setgid programs (HAL-5845): root can mount the Windows drive.
# Add a path here only with a reason in the review.
allowed_setid=()
while IFS= read -r f; do
  path="${f#"$root"}"
  for ok in "${allowed_setid[@]}"; do [ "$path" = "$ok" ] && continue 2; done
  fail "setuid or setgid file: $path"
done < <(find "$root" -xdev -type f -perm /6000)
# The bit stays off after an apt upgrade only through dpkg-statoverride.
grep -q ' /usr/bin/su$' "$root/var/lib/dpkg/statoverride" || fail "no statoverride for /usr/bin/su"

# No file capabilities either (HAL-6181): the other way up to root. The canary
# first proves this extraction and getcap see them, so an empty list means none.
mkdir "$canary/in" "$canary/out"
touch "$canary/in/ping"
setcap cap_net_raw+ep "$canary/in/ping"
tar -czf "$canary/canary.tar.gz" -C "$canary/in" --xattrs --xattrs-include='*' .
extract "$canary/canary.tar.gz" "$canary/out"
getcap -r "$canary/out" | grep -q 'cap_net_raw' || fail "capabilities don't survive extraction, can't check them"
# Add a path here only with a reason in the review.
allowed_caps=()
while IFS= read -r line; do
  path="${line%% *}"
  path="${path#"$root"}"
  for ok in "${allowed_caps[@]}"; do [ "$path" = "$ok" ] && continue 2; done
  fail "file with capabilities: $path (${line#* })"
done < <(getcap -r "$root")

# The NOTICE offers the source through apt-get source, so every apt source
# must carry deb-src.
sources="$root/etc/apt/sources.list.d/debian.sources"
[ "$(grep -c '^Types:' "$sources")" -gt 0 ] || fail "no apt sources"
[ "$(grep '^Types:' "$sources" | grep -vc 'deb-src')" -eq 0 ] || fail "an apt source lacks deb-src"
[ -d "$root/opt/halonic" ] || fail "/opt/halonic is missing"
[ -f "$root/usr/share/doc/halonic-image/NOTICE" ] || fail "licence notice is missing"
[ -f "$root/usr/share/doc/halonic-image/SNAPSHOT.txt" ] || fail "source pointer is missing"
# The image's version (HAL-15161), from image-version next to this script.
image="$(cat "$(dirname "$0")/image-version")"
[ "$(cat "$root/usr/share/doc/halonic-image/IMAGE")" = "$image" ] || fail "IMAGE isn't image-version ($image)"
grep -q '^halonic:' "$root/etc/passwd" || fail "user halonic is missing"
grep -q '^root:[!*]' "$root/etc/shadow" || fail "root password is not locked"
# No translations, man pages or docs (HAL-20583), but every package's copyright
# file (the licences ask for it), and a package dpkg installs later (as
# security-update does) brings none either.
doc="$root/usr/share/doc"
left="$(find "$root/usr/share/locale" "$root/usr/share/man" -mindepth 1 -print -quit)"
[ -z "$left" ] || fail "translations or man pages left: ${left#"$root"}"
left="$(find "$doc" -mindepth 2 ! -type d ! -name copyright ! -path "$doc/halonic-image/*" -print -quit)"
[ -z "$left" ] || fail "docs left: ${left#"$root"}"
while IFS=$'\t' read -r pkg _; do
  [ -f "$doc/$pkg/copyright" ] || fail "no copyright file for $pkg"
done < "$doc/halonic-image/packages.txt"
# acme-libs' doc folder is a link to acme-docs', as libgcc-s1's is to gcc-14-base.
acme="$root/tmp/acme"
for pkg in acme-docs acme-libs; do
  mkdir -p "$acme/$pkg/DEBIAN" "$acme/$pkg/usr/share/doc"
  printf 'Package: %s\nVersion: 1\nArchitecture: all\nMaintainer: Acme <dev@acme.example>\nDescription: docs\n' "$pkg" > "$acme/$pkg/DEBIAN/control"
done
mkdir -p "$acme/acme-docs/usr/share/doc/acme-docs" "$acme/acme-docs/usr/share/man/man1" "$acme/acme-docs/usr/share/locale/nl/LC_MESSAGES"
touch "$acme/acme-docs/usr/share/doc/acme-docs/"{copyright,README} "$acme/acme-docs/usr/share/man/man1/acme.1" \
  "$acme/acme-docs/usr/share/locale/nl/LC_MESSAGES/acme.mo"
ln -s acme-docs "$acme/acme-libs/usr/share/doc/acme-libs"
for pkg in acme-docs acme-libs; do
  chroot "$root" dpkg-deb --build "/tmp/acme/$pkg" "/tmp/acme/$pkg.deb" >/dev/null # leak-guard: allow absolute-path the chroot's own /tmp
done
chroot "$root" dpkg -i /tmp/acme/acme-docs.deb /tmp/acme/acme-libs.deb >/dev/null # leak-guard: allow absolute-path the chroot's own /tmp
[ -f "$doc/acme-docs/copyright" ] || fail "dpkg left out a new package's copyright file"
if [ ! -L "$doc/acme-libs" ] || [ ! -f "$doc/acme-libs/copyright" ]; then fail "dpkg left out a new package's doc folder link"; fi
for gone in doc/acme-docs/README man/man1/acme.1 locale/nl/LC_MESSAGES/acme.mo; do
  [ ! -e "$root/usr/share/$gone" ] || fail "dpkg installed /usr/share/$gone"
done
chroot "$root" dpkg --purge acme-libs acme-docs >/dev/null
rm -rf "$acme"

for pkg in bubblewrap socat ripgrep git ca-certificates libatomic1; do
  grep -q "^$pkg	" "$root/usr/share/doc/halonic-image/packages.txt" || fail "package $pkg missing"
done
# The libraries the agent host (a Node single executable) loads beyond libc
# (HAL-22188): without libatomic.so.1 it exits 127 before it starts.
for lib in libatomic.so.1 libstdc++.so.6 libgcc_s.so.1; do
  chroot "$root" ldconfig -p | grep -qF "$lib " || fail "library $lib missing"
done
# Nothing we don't want: no init system, no editors, no Windows interop helpers.
for bad in systemd nano vim curl wget sudo; do
  if grep -q "^$bad	" "$root/usr/share/doc/halonic-image/packages.txt"; then fail "unexpected package $bad"; fi
done

chroot "$root" bwrap --version
chroot "$root" socat -V | head -2
chroot "$root" rg --version | head -1
chroot "$root" git --version
chroot "$root" su halonic -s /bin/sh -c 'id -un' | grep -qx halonic || fail "cannot run as halonic"

# The runtime updater (HAL-5396, security review W2): every runtime folder is
# root's and not writable by halonic, after an update and after a rollback.
updater=/usr/local/sbin/halonic-runtime
[ "$(stat -c '%U %a' "$root$updater")" = "root 755" ] || fail "$updater must be root's, mode 755"
[ "$(stat -c '%U %a' "$root/usr/local/sbin")" = "root 755" ] || fail "/usr/local/sbin must be root's, mode 755"
image_updater="$canary/updater.image"
cp "$root$updater" "$image_updater"
runtime() { # <version> [<link target>] [<updater>]: a runtime archive owned by uid 1000, with a setuid
  # and a group-writable file, and lib/link pointing at <link target> (lib/data's name by default);
  # with <updater>, that file as sbin/halonic-runtime ("link" makes it a link into bin)
  local dir; dir="$(mktemp -d)"
  mkdir -p "$dir/bin" "$dir/lib"
  printf '#!/bin/sh\necho %s\n' "$1" > "$dir/bin/engine"
  chmod 4775 "$dir/bin/engine"
  echo data > "$dir/lib/data"
  chmod 0666 "$dir/lib/data"
  ln -s "${2:-data}" "$dir/lib/link"
  if [ "${3:-}" = link ]; then
    mkdir "$dir/sbin"
    ln -s ../bin/engine "$dir/sbin/halonic-runtime"
  elif [ -n "${3:-}" ]; then
    mkdir "$dir/sbin"
    install -m 0755 "$3" "$dir/sbin/halonic-runtime"
  fi
  tar -czf "$root/tmp/$1.tar.gz" -C "$dir" --owner=1000 --group=1000 .
  rm -rf "$dir"
  sha256sum "$root/tmp/$1.tar.gz" | cut -d' ' -f1
}
install_runtime() { # <version> <sha256>
  chroot "$root" "$updater" install "$1" "$2" < "$root/tmp/$1.tar.gz"
}
owned_by_root() {
  [ "$(stat -c %u "$root/opt/halonic")" -eq 0 ] || fail "/opt/halonic is not root's"
  [ -z "$(find "$root/opt/halonic" ! -user root -print -quit)" ] || fail "a runtime file is not root's"
  [ -z "$(find "$root/opt/halonic" ! -type l -perm /6022 -print -quit)" ] ||
    fail "a runtime file is writable by group or others, or setuid"
  for file in /opt/halonic/x /opt/halonic/current/bin/x; do
    if chroot "$root" su halonic -s /bin/sh -c "touch $file" 2>/dev/null; then fail "halonic can write $file"; fi
  done
}
links() { echo "$(readlink "$root/opt/halonic/current") $(readlink "$root/opt/halonic/previous" || true)"; }
first="$(runtime 1.0.0)"
second="$(runtime 1.1.0)"
third="$(runtime 1.2.0)"
install_runtime 1.0.0 "$first"
install_runtime 1.1.0 "$second"
[ "$(links)" = "1.1.0 1.0.0" ] || fail "after updates: $(links)"
[ "$(chroot "$root" /opt/halonic/current/bin/engine)" = 1.1.0 ] || fail "current runtime doesn't start"
owned_by_root
chroot "$root" "$updater" rollback
[ "$(links)" = "1.0.0 1.1.0" ] || fail "after rollback: $(links)"
owned_by_root
code=0; install_runtime 1.2.0 "$first" 2>/dev/null || code=$?
[ "$code" -eq 4 ] || fail "a wrong SHA-256 gave exit $code, not 4"
[ ! -e "$root/opt/halonic/1.2.0" ] || fail "a refused archive left files"
install_runtime 1.2.0 "$third"
[ "$(links)" = "1.2.0 1.0.0" ] || fail "after the next update: $(links)"
[ ! -e "$root/opt/halonic/1.1.0" ] || fail "older runtimes are not removed"
[ "$(cat "$root/opt/halonic/current/lib/link")" = data ] || fail "a link inside the runtime is not kept"
owned_by_root
# A link that leaves the version folder could reach a file halonic can write.
for outside in /srv/x ../../x ../bin/../../x; do
  sum="$(runtime 1.3.0 "$outside")"
  code=0; install_runtime 1.3.0 "$sum" 2>/dev/null || code=$?
  [ "$code" -eq 5 ] || fail "a link to $outside gave exit $code, not 5"
  [ -z "$(find "$root/opt/halonic" -maxdepth 1 -name '*1.3.0')" ] || fail "a refused archive left files"
done
[ "$(chroot "$root" su halonic -s /bin/sh -c "$updater status")" = \
  "{\"current\":\"1.2.0\",\"previous\":\"1.0.0\",\"securityUpdated\":\"\",\"image\":\"$image\"}" ] ||
  fail "status is wrong"
# An image without a readable version reports none, never what the file holds.
cp "$root/usr/share/doc/halonic-image/IMAGE" "$canary/IMAGE"
for odd in '' 'x"1' '1 2'; do
  printf '%s\n' "$odd" > "$root/usr/share/doc/halonic-image/IMAGE"
  chroot "$root" "$updater" status | grep -q '"image":""}$' || fail "status reads image '$odd'"
done
rm "$root/usr/share/doc/halonic-image/IMAGE"
chroot "$root" "$updater" status | grep -q '"image":""}$' || fail "status without IMAGE"
cp "$canary/IMAGE" "$root/usr/share/doc/halonic-image/IMAGE"
code=0; chroot "$root" su halonic -s /bin/sh -c "$updater rollback" 2>/dev/null || code=$?
[ "$code" -eq 2 ] || fail "halonic could roll back (exit $code)"
# The archive runtime-archive.sh packs (HAL-14644): the same bytes from the same
# input, root's files only, and the updater installs it and it starts.
packed="$(mktemp -d)"
printf '#!/bin/sh\necho packed\n' > "$packed/host"
"$(dirname "$0")/runtime-archive.sh" "$packed/host" 1.4.0 "$packed/a" >/dev/null
"$(dirname "$0")/runtime-archive.sh" "$packed/host" 1.4.0 "$packed/b" >/dev/null
cmp -s "$packed/a/halonic-runtime.tar.gz" "$packed/b/halonic-runtime.tar.gz" || fail "the runtime archive is not reproducible"
[ "$(tar -tvzf "$packed/a/halonic-runtime.tar.gz" --numeric-owner | awk '{ print $1, $2, $6 }')" = \
  "$(printf '%s\n' 'drwxr-xr-x 0/0 bin/' '-rwxr-xr-x 0/0 bin/halonic-agent-host' \
    'drwxr-xr-x 0/0 sbin/' '-rwxr-xr-x 0/0 sbin/halonic-runtime')" ] ||
  fail "the runtime archive holds other files, owners or modes"
tar -xzOf "$packed/a/halonic-runtime.tar.gz" sbin/halonic-runtime | cmp -s - "$image_updater" ||
  fail "the runtime archive's updater isn't files/halonic-runtime"
code=0; "$(dirname "$0")/runtime-archive.sh" "$packed/host" ../x "$packed/c" 2>/dev/null || code=$?
if [ "$code" -ne 1 ] || [ -e "$packed/c" ]; then fail "runtime-archive.sh took a version the updater refuses"; fi
sum="$(sed -n 's/.*"sha256":"\([0-9a-f]*\)".*/\1/p' "$packed/a/halonic-runtime.json")"
[ "$sum" = "$(sha256sum "$packed/a/halonic-runtime.tar.gz" | cut -d' ' -f1)" ] || fail "halonic-runtime.json has the wrong SHA-256"
# The version is the release and the archive's hash (HAL-22101).
packed_version="$(sed -n 's/.*"version":"\([^"]*\)".*/\1/p' "$packed/a/halonic-runtime.json")"
[ "$packed_version" = "1.4.0+${sum:0:12}" ] || fail "halonic-runtime.json's version isn't 1.4.0+ the archive's hash: $packed_version"
chroot "$root" "$updater" install "$packed_version" "$sum" < "$packed/a/halonic-runtime.tar.gz" >/dev/null
[ "$(chroot "$root" /opt/halonic/current/bin/halonic-agent-host)" = packed ] || fail "the packed runtime doesn't start"
owned_by_root
rm -rf "$packed"
# Overlapping steps (HAL-15134): Studio's time limit kills wsl.exe, not the
# updater, so a retry can start while an install still runs. The first install
# holds the lock while it waits for its archive on a pipe; a rollback meanwhile
# gives up with exit 8, and a second install waits and runs after it. Both
# versions end up fully checked, and no unpack folder is left.
fifth="$(runtime 1.5.0)"
sixth="$(runtime 1.6.0)"
lock="$root/var/lib/halonic/lock"
mkfifo "$root/tmp/held"
exec 8<>"$root/tmp/held"
chroot "$root" "$updater" install 1.5.0 "$fifth" < "$root/tmp/held" >/dev/null 8>&- &
held=$!
for _ in $(seq 100); do flock -n "$lock" true 2>/dev/null || break; sleep 0.1; done
if flock -n "$lock" true 2>/dev/null; then fail "an install didn't take the lock"; fi
code=0; chroot "$root" "$updater" rollback 2>/dev/null 8>&- || code=$?
[ "$code" -eq 8 ] || fail "a rollback during an install gave exit $code, not 8"
install_runtime 1.6.0 "$sixth" >/dev/null 8>&- &
waiting=$!
sleep 1
kill -0 "$waiting" 2>/dev/null || fail "a second install didn't wait for the first"
[ -z "$(find "$root/opt/halonic" -maxdepth 1 -name '.incoming-1.6.0*')" ] || fail "a second install unpacked during the first"
cat "$root/tmp/1.5.0.tar.gz" >&8
exec 8>&-
wait "$held" || fail "the first of two installs failed"
wait "$waiting" || fail "the second of two installs failed"
rm "$root/tmp/held"
[ "$(links)" = "1.6.0 1.5.0" ] || fail "after two overlapping installs: $(links)"
for version in 1.5.0 1.6.0; do
  [ "$(chroot "$root" "/opt/halonic/$version/bin/engine")" = "$version" ] || fail "an overlapping install left $version incomplete"
done
[ -z "$(find "$root/opt/halonic" -maxdepth 1 -name '.incoming-*')" ] || fail "an install left its unpack folder"
owned_by_root
# The updater travels with the runtime (HAL-15161): install puts the version's
# sbin/halonic-runtime in place, root's, and keeps the image's copy once; a
# version without one gets the image's copy back, and so does a rollback to
# it, so the updater always matches `current` (1.7.0 with one, 1.8.0 without,
# then back to 1.7.0). An updater that is a link, or doesn't start, is refused
# before anything changes.
cmp -s "$root$updater" "$image_updater" || fail "an archive without sbin/halonic-runtime changed the updater"
newer="$canary/updater.newer"
{ cat "$image_updater"; echo "# 1.7.0"; } > "$newer"
seventh="$(runtime 1.7.0 data "$newer")"
install_runtime 1.7.0 "$seventh" >/dev/null
cmp -s "$root$updater" "$newer" || fail "install didn't put the version's updater in place"
[ "$(stat -c '%U %a' "$root$updater")" = "root 755" ] || fail "the new updater isn't root's, mode 755"
cmp -s "$root/usr/local/sbin/.halonic-runtime.image" "$image_updater" || fail "the image's updater wasn't kept"
eighth="$(runtime 1.8.0)"
install_runtime 1.8.0 "$eighth" >/dev/null
cmp -s "$root$updater" "$image_updater" || fail "a version without sbin/halonic-runtime kept another's updater"
chroot "$root" "$updater" rollback >/dev/null
[ "$(links)" = "1.7.0 1.8.0" ] || fail "after rolling back to 1.7.0: $(links)"
cmp -s "$root$updater" "$newer" || fail "rollback didn't bring back 1.7.0's updater"
if chroot "$root" su halonic -s /bin/sh -c "touch /usr/local/sbin/x" 2>/dev/null; then fail "halonic can write /usr/local/sbin"; fi
printf '#!/bin/sh\nexit 1\n' > "$canary/updater.failing"
for bad in link "$canary/updater.failing"; do
  sum="$(runtime 1.9.0 data "$bad")"
  code=0; install_runtime 1.9.0 "$sum" 2>/dev/null || code=$?
  [ "$code" -eq 5 ] || fail "an archive whose updater is ${bad##*/} gave exit $code, not 5"
  cmp -s "$root$updater" "$newer" || fail "an archive whose updater is ${bad##*/} replaced it"
  [ "$(links)" = "1.7.0 1.8.0" ] || fail "an archive whose updater is ${bad##*/} switched current: $(links)"
done
[ -z "$(find "$root/usr/local/sbin" -name '.halonic-runtime.??????')" ] || fail "a refused updater left its copy"
owned_by_root
# An update Studio's time limit cut off inside dpkg (HAL-12672): socat is left
# half-configured, and its package script sets a file capability. Offline, so
# a stand-in apt-get fails on update: the next security-update still finishes
# socat and drops the capability, and doesn't say updates ran.
socat_status() { chroot "$root" dpkg-query -W -f "\${Status}" socat; }
cut_off_socat() {
  sed -i '/^Package: socat$/,/^$/ s/^Status: install ok installed$/Status: install ok half-configured/' \
    "$root/var/lib/dpkg/status"
  [ "$(socat_status)" = "install ok half-configured" ] || fail "couldn't cut off socat"
}
cut_off_socat
postinst="$root/var/lib/dpkg/info/socat.postinst"
[ ! -e "$postinst" ] || mv "$postinst" "$postinst.orig"
printf '#!/bin/sh\nprintf "#!/bin/sh\\n" > /usr/bin/cut-off-cap\nsetcap cap_net_raw+ep /usr/bin/cut-off-cap\n' > "$postinst"
chmod 0755 "$postinst"
printf '#!/bin/sh\necho offline >&2\nexit 100\n' > "$root/usr/sbin/apt-get"
chmod 0755 "$root/usr/sbin/apt-get"
code=0; chroot "$root" "$updater" security-update >/dev/null 2>&1 || code=$?
[ "$code" -ne 0 ] || fail "security updates succeeded offline"
[ "$(socat_status)" = "install ok installed" ] || fail "a cut-off update wasn't finished: $(socat_status)"
[ -z "$(getcap -r "$root/usr")" ] || fail "finishing a cut-off update left a file capability: $(getcap -r "$root/usr")"
chroot "$root" "$updater" status | grep -q '"securityUpdated":""' || fail "a failed update says updates ran"
# A package script that sets a capability and then fails (HAL-12766): first
# while finishing socat, then in the upgrade. Each run fails, and still drops
# the setuid bit and the capability before it stops.
printf '#!/bin/sh\nsetcap cap_net_raw+ep /usr/bin/cut-off-cap\nexit 1\n' > "$postinst"
cut_off_socat
code=0; chroot "$root" "$updater" security-update >/dev/null 2>&1 || code=$?
[ "$code" -ne 0 ] || fail "a failing package script didn't fail the update"
[ "$(socat_status)" = "install ok half-configured" ] || fail "socat's failing script didn't run: $(socat_status)"
[ -z "$(getcap -r "$root/usr")" ] || fail "a failing package script left a file capability: $(getcap -r "$root/usr")"
sed -i '/^Package: socat$/,/^$/ s/^Status: install ok half-configured$/Status: install ok installed/' \
  "$root/var/lib/dpkg/status"
cat > "$root/usr/sbin/apt-get" <<'APT'
#!/bin/sh
case " $* " in *" upgrade "*)
  printf '#!/bin/sh\n' > /usr/bin/failed-suid
  chmod 4755 /usr/bin/failed-suid
  setcap cap_net_raw+ep /usr/bin/cut-off-cap
  exit 1 ;;
esac
APT
code=0; chroot "$root" "$updater" security-update >/dev/null 2>&1 || code=$?
[ "$code" -ne 0 ] || fail "a failing upgrade succeeded"
[ "$(stat -c %a "$root/usr/bin/failed-suid")" = 755 ] || fail "a failing upgrade left a setuid program"
[ -z "$(getcap -r "$root/usr")" ] || fail "a failing upgrade left a file capability: $(getcap -r "$root/usr")"
chroot "$root" "$updater" status | grep -q '"securityUpdated":""' || fail "a failed upgrade says updates ran"
rm -f "$postinst" "$root/usr/bin/cut-off-cap" "$root/usr/bin/failed-suid"
chroot "$root" dpkg-statoverride --remove /usr/bin/failed-suid
[ ! -e "$postinst.orig" ] || mv "$postinst.orig" "$postinst"
# Security updates, with a stand-in apt-get (first on the updater's PATH) whose
# upgrade brings a new setuid program, a setgid program of another system user
# and a program with a file capability: the bits and the capability must go,
# and the bits stay gone.
cat > "$root/usr/sbin/apt-get" <<'APT'
#!/bin/sh
# Like the real apt-get, it refuses while dpkg has unfinished work.
[ -z "$(dpkg --audit)" ] || { echo "E: dpkg was interrupted" >&2; exit 100; }
case " $* " in *" upgrade "*)
  for f in new-suid new-sgid new-cap; do printf '#!/bin/sh\n' > "/usr/bin/$f"; chmod 0755 "/usr/bin/$f"; done
  chmod 4755 /usr/bin/new-suid
  chown daemon:daemon /usr/bin/new-sgid
  chmod 2755 /usr/bin/new-sgid
  setcap cap_net_raw+ep /usr/bin/new-cap ;;
esac
APT
chmod 0755 "$root/usr/sbin/apt-get"
# halonic's own setuid file is outside /usr: the updater must not touch it, or
# halonic could swap it for a link and have root chown its target.
chroot "$root" su halonic -s /bin/sh -c 'touch ~/own-suid && chmod 4755 ~/own-suid'
own="$(chroot "$root" su halonic -s /bin/sh -c 'echo ~/own-suid')"
chroot "$root" "$updater" security-update | grep -q '^security updates installed' || fail "security updates didn't run"
rm "$root/usr/sbin/apt-get"
[ "$(stat -c %a "$root/usr/bin/new-suid")" = 755 ] || fail "an upgrade left a setuid program"
chroot "$root" dpkg-statoverride --list /usr/bin/new-suid | grep -q ' 755 ' || fail "no statoverride keeps it off"
[ "$(stat -c '%U %a' "$root/usr/bin/new-sgid")" = "daemon 755" ] || fail "an upgrade left another user's setgid program"
chroot "$root" dpkg-statoverride --list /usr/bin/new-sgid | grep -q '^daemon daemon 755 ' ||
  fail "no statoverride keeps another user's setgid bit off"
[ -z "$(getcap -r "$root/usr")" ] || fail "an upgrade left a file capability: $(getcap -r "$root/usr")"
[ "$(stat -c %a "$root$own")" = 4755 ] || fail "the updater changed a file in halonic's home folder"
if chroot "$root" dpkg-statoverride --list "$own" >/dev/null; then
  fail "the updater added a statoverride for a file in halonic's home folder"
fi
chroot "$root" "$updater" status | grep -q '"securityUpdated":"[0-9]\{4\}-' || fail "status doesn't say when updates ran"
chroot "$root" "$updater" security-update | grep -q '^skipped' || fail "security updates ran twice in a day"
# Import mounts (HAL-5402, HAL-12443), with a stand-in mount (first on the
# updater's PATH) that writes down its arguments: the chroot has no drvfs.
# import-mount takes the folder on standard input only, refuses one that isn't
# an absolute drive folder, mounts it read-only for halonic at a fresh name
# under /mnt/halonic and removes the mount point when the mount fails; it
# refuses a missing /mnt/halonic, a link there or one halonic could write.
imports="$root/mnt/halonic"
cat > "$root/usr/sbin/mount" <<'MOUNT'
#!/bin/sh
[ ! -e /tmp/mount-fails ] || exit 32 # leak-guard: allow absolute-path the chroot's own /tmp
printf '%s\n' "$@" > /tmp/mount-args # leak-guard: allow absolute-path the chroot's own /tmp
MOUNT
chmod 0755 "$root/usr/sbin/mount"
drive=C:
acme="$drive\\Work\\acme"
import_mount() { # <stdin text>: runs import-mount as root, prints its output, returns its exit code
  printf '%s' "$1" | chroot "$root" "$updater" import-mount 2>/dev/null
}
code=0; import_mount "$acme
" >/dev/null || code=$?
[ "$code" -eq 1 ] || fail "a missing /mnt/halonic gave exit $code, not 1"
ln -s /tmp "$imports"
code=0; import_mount "$acme
" >/dev/null || code=$?
[ "$code" -eq 1 ] || fail "a link at /mnt/halonic gave exit $code, not 1"
[ -z "$(find "$root/tmp" -maxdepth 1 -name 'import-*' -print -quit)" ] || fail "a mount point was made through the link"
rm "$imports"
install -d -m 0757 -o root -g root "$imports"
code=0; import_mount "$acme
" >/dev/null || code=$?
[ "$code" -eq 1 ] || fail "a /mnt/halonic others can write gave exit $code, not 1"
chmod 0755 "$imports"
point="$(import_mount "$acme
")" || fail "import-mount failed"
[[ "$point" =~ ^/mnt/halonic/import-[0-9a-f]{32}$ ]] || fail "import-mount printed $point"
[ "$(stat -c '%U %a' "$root$point")" = "root 700" ] || fail "the mount point isn't root's with mode 700"
uid="$(chroot "$root" id -u halonic)"
gid="$(chroot "$root" id -g halonic)"
[ "$(cat "$root/tmp/mount-args")" = "$(printf '%s\n' -t drvfs "$acme" "$point" -o "ro,noexec,nosuid,nodev,uid=$uid,gid=$gid,umask=077")" ] ||
  fail "import-mount ran mount with: $(cat "$root/tmp/mount-args")"
second="$(import_mount "$acme
")"
[ "$second" != "$point" ] || fail "two imports got the same mount point"
chroot "$root" "$updater" import-unmount "${second##*/}" >/dev/null
for folder in "$drive\\" "$drive" "$drive\\Work\\..\\x" "$drive\\Work\\.\\x" "$drive\\Work\\\\x" "$drive\\Work\\" \
  '\\server\share\x' 'c:/Work' "$acme$(printf '\tb')" ''; do
  rm -f "$root/tmp/mount-args"
  code=0; import_mount "$folder
" >/dev/null || code=$?
  [ "$code" -eq 2 ] || fail "the folder '$folder' gave exit $code, not 2"
  [ ! -e "$root/tmp/mount-args" ] || fail "the folder '$folder' was mounted"
done
code=0; import_mount "$acme
$drive\\Work\\other
" >/dev/null || code=$?
[ "$code" -eq 2 ] || fail "two folders gave exit $code, not 2"
code=0; echo "$acme" | chroot "$root" "$updater" import-mount "$acme" >/dev/null 2>&1 || code=$?
[ "$code" -eq 2 ] || fail "a folder on the command line gave exit $code, not 2"
code=0; echo "$acme" | chroot "$root" su halonic -s /bin/sh -c "$updater import-mount" >/dev/null 2>&1 || code=$?
[ "$code" -eq 2 ] || fail "halonic could mount a folder (exit $code)"
touch "$root/tmp/mount-fails"
code=0; import_mount "$acme
" >/dev/null || code=$?
rm "$root/tmp/mount-fails"
[ "$code" -eq 1 ] || fail "a failed mount gave exit $code, not 1"
[ "$(find "$imports" -mindepth 1 -maxdepth 1 | wc -l)" -eq 1 ] || fail "a failed mount left its mount point"
# import-unmount takes a name only, never a path, and halonic can't run it.
for name in ../x "$point" import-0123 import-0123456789ABCDEF0123456789ABCDEF ''; do
  code=0; chroot "$root" "$updater" import-unmount "$name" >/dev/null 2>&1 || code=$?
  [ "$code" -eq 2 ] || fail "import-unmount '$name' gave exit $code, not 2"
done
code=0; chroot "$root" su halonic -s /bin/sh -c "$updater import-unmount ${point##*/}" 2>/dev/null || code=$?
[ "$code" -eq 2 ] || fail "halonic could unmount an import (exit $code)"
chroot "$root" "$updater" import-unmount "${point##*/}" | grep -q '^unmounted' || fail "import-unmount failed"
[ ! -e "$root$point" ] || fail "import-unmount left the mount point"
rm -f "$root/usr/sbin/mount" "$root/tmp/mount-args"
# Import mounts a crash left behind: a folder named import- and 32 hex digits
# goes; a project's folder, one with another name, a link and a folder holding
# a file stay (the step never deletes contents); a second run changes nothing
# more; halonic can't run it; nothing happens with no /mnt/halonic.
stale=import-0123456789abcdef0123456789abcdef
mkdir "$imports/acme" "$imports/$stale" "$imports/import-0123" "$imports/import-0123456789ABCDEF0123456789ABCDEF" "$imports/$stale.old"
ln -s /tmp "$imports/import-fedcba9876543210fedcba9876543210"
mkdir "$imports/import-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
touch "$imports/import-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/file"
code=0; out="$(chroot "$root" "$updater" cleanup-import-mounts 2>/dev/null)" || code=$?
[ "$code" -eq 7 ] || fail "a folder with a file gave exit $code, not 7"
[ "$out" = "cleaned 1 import mounts, 1 left" ] || fail "cleanup said: $out"
[ ! -e "$imports/$stale" ] || fail "the stale mount point stayed"
for stays in acme import-0123 import-0123456789ABCDEF0123456789ABCDEF "$stale.old" import-fedcba9876543210fedcba9876543210; do
  [ -e "$imports/$stays" ] || [ -L "$imports/$stays" ] || fail "$stays was removed"
done
[ -f "$imports/import-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/file" ] || fail "a file was deleted"
code=0; chroot "$root" su halonic -s /bin/sh -c "$updater cleanup-import-mounts" 2>/dev/null || code=$?
[ "$code" -eq 2 ] || fail "halonic could clean up import mounts (exit $code)"
# prepare (HAL-21484): the clean-up's lines, then the status on the last
# line, and exit 0 even with a mount left; halonic can't run it. Its project
# clean-up (HAL-22662) takes the empty folders with a project's name.
code=0; out="$(chroot "$root" "$updater" prepare 2>/dev/null)" || code=$?
[ "$code" -eq 0 ] || fail "prepare with a mount left gave exit $code, not 0"
[ "$(printf '%s\n' "$out" | head -n 1)" = "cleaned 0 import mounts, 1 left" ] || fail "prepare's clean-up said: $out"
[ "$(printf '%s\n' "$out" | sed -n 2p)" = "cleaned 2 project mounts, 0 left" ] || fail "prepare's project clean-up said: $out"
[ ! -e "$imports/acme" ] && [ ! -e "$imports/import-0123" ] || fail "prepare left an empty project mount point"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "$(chroot "$root" "$updater" status)" ] || fail "prepare's status said: $out"
code=0; chroot "$root" su halonic -s /bin/sh -c "$updater prepare" 2>/dev/null || code=$?
[ "$code" -eq 2 ] || fail "halonic could run prepare (exit $code)"
# Project mounts (HAL-22662), with the stand-in mount again. project-mount
# takes a name made of lowercase letters, digits and dashes, never an import
# mount's, and the folder on standard input only; it mounts read-write for
# halonic alone at /mnt/halonic/<name>, made fresh: a name that exists, or a
# link there, is refused and nothing is mounted. halonic can't run it.
cat > "$root/usr/sbin/mount" <<'MOUNT'
#!/bin/sh
[ ! -e /tmp/mount-fails ] || exit 32 # leak-guard: allow absolute-path the chroot's own /tmp
printf '%s\n' "$@" > /tmp/mount-args # leak-guard: allow absolute-path the chroot's own /tmp
MOUNT
chmod 0755 "$root/usr/sbin/mount"
project_mount() { # <name> <stdin text>: runs project-mount as root, prints its output, returns its exit code
  printf '%s' "$2" | chroot "$root" "$updater" project-mount "$1" 2>/dev/null
}
refused() { # <what>: the last step gave exit 2 and mounted nothing
  [ "$code" -eq 2 ] || fail "$1 gave exit $code, not 2"
  [ ! -e "$root/tmp/mount-args" ] || fail "$1 was mounted"
}
point="$(project_mount acme-demo "$acme
")" || fail "project-mount failed"
[ "$point" = /mnt/halonic/acme-demo ] || fail "project-mount printed $point"
[ "$(stat -c '%U %a' "$root$point")" = "root 700" ] || fail "the project mount point isn't root's with mode 700"
[ "$(cat "$root/tmp/mount-args")" = "$(printf '%s\n' -t drvfs "$acme" "$point" -o "uid=$uid,gid=$gid,umask=077,nosuid,nodev")" ] ||
  fail "project-mount ran mount with: $(cat "$root/tmp/mount-args")"
rm -f "$root/tmp/mount-args"
code=0; project_mount acme-demo "$acme
" >/dev/null || code=$?
refused "a name already mounted"
ln -s /tmp "$imports/acme-link"
code=0; project_mount acme-link "$acme
" >/dev/null || code=$?
refused "a link at the mount point"
for name in '' -acme Acme 'acme demo' acme/x ../x acme. "$stale" "$(printf 'a%.0s' {1..101})"; do
  code=0; project_mount "$name" "$acme
" >/dev/null || code=$?
  refused "the name '$name'"
done
code=0; project_mount acme-two "$acme
$drive\\Work\\other
" >/dev/null || code=$?
refused "two folders"
code=0; project_mount acme-two "$drive\\Work\\..\\x
" >/dev/null || code=$?
refused "a folder with .."
code=0; echo "$acme" | chroot "$root" "$updater" project-mount acme-two "$acme" >/dev/null 2>&1 || code=$?
refused "a folder on the command line"
code=0; echo "$acme" | chroot "$root" su halonic -s /bin/sh -c "$updater project-mount acme-two" >/dev/null 2>&1 || code=$?
refused "halonic's project-mount"
[ ! -e "$imports/acme-two" ] || fail "a refused project-mount left its mount point"
touch "$root/tmp/mount-fails"
code=0; project_mount acme-fails "$acme
" >/dev/null || code=$?
rm "$root/tmp/mount-fails"
[ "$code" -eq 1 ] || fail "a failed project mount gave exit $code, not 1"
[ ! -e "$imports/acme-fails" ] || fail "a failed project mount left its mount point"
# project-unmount takes a project's name only, never a path or an import's,
# and halonic can't run it.
for name in ../x "$point" "$stale" acme-link ''; do
  code=0; chroot "$root" "$updater" project-unmount "$name" >/dev/null 2>&1 || code=$?
  [ "$code" -eq 2 ] || fail "project-unmount '$name' gave exit $code, not 2"
done
[ -L "$imports/acme-link" ] || fail "project-unmount removed a link"
code=0; chroot "$root" su halonic -s /bin/sh -c "$updater project-unmount acme-demo" 2>/dev/null || code=$?
[ "$code" -eq 2 ] || fail "halonic could unmount a project (exit $code)"
chroot "$root" "$updater" project-unmount acme-demo | grep -q '^unmounted' || fail "project-unmount failed"
[ ! -e "$root$point" ] || fail "project-unmount left the mount point"
# Project mounts a crash or a stopped host left: an empty folder with a
# project's name goes; a folder holding a file, a link, an import mount's and
# a wrong name stay; a second run changes nothing more; halonic can't run it.
mkdir "$imports/acme-stale" "$imports/acme-full" "$imports/$stale" "$imports/Acme"
touch "$imports/acme-full/file"
code=0; out="$(chroot "$root" "$updater" cleanup-project-mounts 2>/dev/null)" || code=$?
[ "$code" -eq 7 ] || fail "a project folder with a file gave exit $code, not 7"
[ "$out" = "cleaned 1 project mounts, 1 left" ] || fail "cleanup-project-mounts said: $out"
[ ! -e "$imports/acme-stale" ] || fail "the stale project mount point stayed"
[ -f "$imports/acme-full/file" ] || fail "the project clean-up deleted a file"
[ -L "$imports/acme-link" ] && [ -d "$imports/$stale" ] && [ -d "$imports/Acme" ] || fail "the project clean-up removed what isn't a project mount"
code=0; out="$(chroot "$root" "$updater" cleanup-project-mounts 2>/dev/null)" || code=$?
[ "$code" -eq 7 ] && [ "$out" = "cleaned 0 project mounts, 1 left" ] || fail "a second project clean-up said: $out (exit $code)"
code=0; chroot "$root" su halonic -s /bin/sh -c "$updater cleanup-project-mounts" 2>/dev/null || code=$?
[ "$code" -eq 2 ] || fail "halonic could clean up project mounts (exit $code)"
rm -f "$root/usr/sbin/mount" "$root/tmp/mount-args"
rm -rf "$imports"
chroot "$root" "$updater" cleanup-import-mounts | grep -q '^nothing to clean up' || fail "a missing /mnt/halonic wasn't fine"
chroot "$root" "$updater" cleanup-project-mounts | grep -q '^nothing to clean up' || fail "a missing /mnt/halonic wasn't fine for projects"
echo "OK: image checks passed"
