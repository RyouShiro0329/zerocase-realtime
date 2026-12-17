#!/usr/bin/env bash
# 下載 Godot 官方的 webrtc-native 外掛（APK、Windows、Linux 用；網頁版用瀏覽器內建的 WebRTC，不需要）。
# 外掛的二進位檔不進倉庫，固定版本並核對雜湊；只留用得到的平臺。
set -euo pipefail
cd "$(dirname "$0")/.."
VER=1.2.2-stable
SHA=98e9446921740d995bd9ca1be48798dc3c2ceed51e044a25ce18b3cff11f56e5
[ -f addons/webrtc_native/.version ] && [ "$(cat addons/webrtc_native/.version)" = "$VER" ] && exit 0
TMP="$(mktemp -d)"
curl -sSL --retry 3 -o "$TMP/w.zip" "https://github.com/godotengine/webrtc-native/releases/download/$VER/godot-extension-webrtc_native.zip"
echo "$SHA  $TMP/w.zip" | sha256sum -c - >/dev/null
unzip -q "$TMP/w.zip" -d "$TMP/x"
rm -rf addons/webrtc_native; mkdir -p addons
cp -r "$TMP/x/addons/webrtc_native" addons/
find addons/webrtc_native/lib -mindepth 1 -maxdepth 1 ! -name '*android*arm64*' ! -name '*windows*x86_64*' ! -name '*linux*x86_64*' -exec rm -rf {} +
echo "$VER" > addons/webrtc_native/.version
rm -rf "$TMP"
