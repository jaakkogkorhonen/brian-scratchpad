#!/bin/bash
set -euo pipefail

usage() {
  echo "Usage: scripts/package-mac.sh VERSION OUTDIR [--local]" >&2
  echo "Release env: MACOS_SIGNING_IDENTITY, MACOS_INSTALLER_IDENTITY, MACOS_NOTARY_PROFILE" >&2
  exit 2
}

[[ $# -ge 2 && $# -le 3 ]] || usage
version=$1
outdir=$2
mode=${3:-release}
[[ "$mode" == release || "$mode" == --local ]] || usage
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9.-]+)?$ ]] || { echo "Invalid version: $version" >&2; exit 2; }
[[ "$(uname -s)" == Darwin ]] || { echo "macOS packaging must run on macOS" >&2; exit 1; }

repo=$(cd "$(dirname "$0")/.." && pwd)
source=${SCRATCHPAD_SERVER_SOURCE:-$repo}
source=$(cd "$source" && pwd)
export MACOSX_DEPLOYMENT_TARGET=13.0
outdir=$(mkdir -p "$outdir" && cd "$outdir" && pwd)
for tool in go swiftc codesign pkgbuild productbuild ditto; do command -v "$tool" >/dev/null || { echo "Missing required tool: $tool" >&2; exit 1; }; done

bundle_id=fi.gapps.Scratchpad
identity=-
installer_identity=
if [[ "$mode" != --local ]]; then
  : "${MACOS_SIGNING_IDENTITY:?Set MACOS_SIGNING_IDENTITY to a Developer ID Application identity}"
  : "${MACOS_INSTALLER_IDENTITY:?Set MACOS_INSTALLER_IDENTITY to a Developer ID Installer identity}"
  : "${MACOS_NOTARY_PROFILE:?Set MACOS_NOTARY_PROFILE to a notarytool keychain profile}"
  for tool in productsign xcrun spctl; do command -v "$tool" >/dev/null || { echo "Missing required tool: $tool" >&2; exit 1; }; done
  identity=$MACOS_SIGNING_IDENTITY
  installer_identity=$MACOS_INSTALLER_IDENTITY
fi

tmp=$(mktemp -d "${TMPDIR:-/tmp}/scratchpad-mac.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
app="$tmp/Scratchpad.app"
contents="$app/Contents"
resources="$contents/Resources"
mkdir -p "$contents/MacOS" "$resources/scripts"

if [[ ! -f "$repo/cmd/mac-launcher/main.swift" ]]; then echo "Missing launcher source: cmd/mac-launcher/main.swift" >&2; exit 1; fi
swiftc -O -module-cache-path "${SWIFT_MODULE_CACHE_PATH:-$tmp/swift-cache}" -framework Cocoa "$repo/cmd/mac-launcher/WorkspaceListener.swift" "$repo/cmd/mac-launcher/main.swift" -o "$contents/MacOS/Scratchpad"
chmod 0755 "$contents/MacOS/Scratchpad"

# Build the service from its source checkout, rather than a development binary.
if [[ ! -f "$source/main.go" ]]; then echo "Missing server source: $source/main.go" >&2; exit 1; fi
(cd "$source" && CGO_ENABLED=0 GOOS=darwin go build -trimpath -buildvcs=false -ldflags "-s -w -X main.buildVersion=$version" -o "$resources/scratchpad" .)
chmod 0755 "$resources/scratchpad"

# Keep the installed helper set explicit. No local config, tokens, databases, or
# user-specific files are copied into the app.
for file in brian-schema.py calendar-auth.py calendar-token connect-calendar drive drive.py odoo-test-commit odoo-test-read; do
  [[ -f "$source/scripts/$file" ]] || { echo "Missing runtime script: scripts/$file" >&2; exit 1; }
  cp "$source/scripts/$file" "$resources/scripts/$file"
  case "$file" in
    drive|calendar-token|connect-calendar) sed -i '' 's/ -I / -I -B /' "$resources/scripts/$file" ;;
  esac
done
chmod 0755 "$resources/scripts/calendar-token" "$resources/scripts/connect-calendar" \
  "$resources/scripts/drive" "$resources/scripts/odoo-test-commit" "$resources/scripts/odoo-test-read"
[[ -x "$repo/scripts/bundle-python.sh" ]] || { echo "Missing executable scripts/bundle-python.sh" >&2; exit 1; }
"$repo/scripts/bundle-python.sh" "$resources/python"
[[ -x "$resources/python/bin/python3" ]] || { echo "bundled Python is missing bin/python3" >&2; exit 1; }

cat > "$contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleExecutable</key><string>Scratchpad</string>
  <key>CFBundleIdentifier</key><string>$bundle_id</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Scratchpad</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST

while IFS= read -r -d '' binary; do
  if [[ $(/usr/bin/file -b "$binary") == *Mach-O* ]]; then
    if [[ "$mode" == --local ]]; then
      codesign --force --sign - "$binary"
    else
      codesign --force --options runtime --timestamp --sign "$identity" "$binary"
    fi
  fi
done < <(find "$resources" -type f \( -perm -111 -o -name "*.so" -o -name "*.dylib" -o -name "python*" \) -print0)
if [[ "$mode" == --local ]]; then
  codesign --force --sign - "$contents/MacOS/Scratchpad"
  codesign --force --sign - "$app"
else
  codesign --force --options runtime --timestamp --sign "$identity" "$contents/MacOS/Scratchpad"
  codesign --force --options runtime --timestamp --sign "$identity" "$app"
fi
codesign --verify --deep --strict --verbose=2 "$app"

unsigned="$tmp/Scratchpad-unsigned.pkg"
pkg="$outdir/Scratchpad-$version.pkg"
component_plist="$tmp/scratchpad-component.plist"
mkdir "$tmp/root"
mv "$app" "$tmp/root/"
cat > "$component_plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><array><dict>
  <key>RootRelativeBundlePath</key><string>Scratchpad.app</string>
  <key>BundleIsRelocatable</key><false/>
  <key>BundleIsVersionChecked</key><true/>
  <key>BundleHasStrictIdentifier</key><true/>
  <key>BundleOverwriteAction</key><string>upgrade</string>
</dict></array></plist>
PLIST
pkgbuild --root "$tmp/root" --component-plist "$component_plist" --identifier "$bundle_id.pkg" --version "$version" --install-location /Applications "$tmp/Scratchpad-component.pkg"
productbuild --distribution "$repo/scripts/mac-distribution.xml" --package-path "$tmp" "$unsigned"
if [[ "$mode" == --local ]]; then
  pkg="$outdir/Scratchpad-$version-local.pkg"
  cp "$unsigned" "$pkg"
else
  signed="$tmp/Scratchpad-$version.pkg"
  productsign --sign "$installer_identity" "$unsigned" "$signed"
  pkgutil --check-signature "$signed"
  xcrun notarytool submit "$signed" --keychain-profile "$MACOS_NOTARY_PROFILE" --wait
  xcrun stapler staple "$signed"
  xcrun stapler validate "$signed"
  spctl --assess --type install --verbose=2 "$signed"
  cp "$signed" "$pkg"
fi

(cd "$outdir" && shasum -a 256 "${pkg##*/}" > "${pkg##*/}.sha256")
echo "Created $pkg"
if [[ "$mode" == --local ]]; then
  echo "Local mode: ad-hoc app signature; package is unsigned and not notarized."
fi
