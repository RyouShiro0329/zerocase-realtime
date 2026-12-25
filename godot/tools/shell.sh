#!/usr/bin/env bash
# 殼（APK 裡掛內容包之前就生效的東西）有沒有改過。改過就要把 SHELL 加一，那一次更新主人要重新安裝 APK。
# 往日餘暉靠人記得加；這裡改成算雜湊比對，忘了加就不讓建置。
# 用法：bash tools/shell.sh check   對不上就失敗（build.sh 與測試會跑）
#       bash tools/shell.sh bump    SHELL 加一並記下新的雜湊（先告訴主人這次要重裝 APK）
set -euo pipefail
cd "$(dirname "$0")/.."
LOCK=boot/shell.lock
sum() {
  { cat boot/boot.gd boot/pack_store.gd boot/pack_key.gd boot/boot.tscn boot/ui_font.tres boot/*.woff2 boot/*.webp project.godot icon/*.png tools/fetch_addons.sh
    grep -vE '^version/(code|name)=' export_presets.cfg
    "${GODOT:-godot}" --version | cut -d. -f1-3
  } | sha256sum | cut -c1-16
}
num() { sed -n 's/^const SHELL := \([0-9]*\).*/\1/p' boot/pack_store.gd; }
case "${1:-check}" in
  check) [ "$(cat "$LOCK" 2>/dev/null)" = "$(num) $(sum)" ] || { echo "殼改過了（目前第 $(num) 代），但 SHELL 沒有加一：先告訴主人這次要重新安裝 APK，再跑 bash tools/shell.sh bump"; exit 1; }
    echo "殼：第 $(num) 代，沒有改過" ;;
  bump) sed -i "s/^const SHELL := [0-9]*/const SHELL := $(( $(num) + 1 ))/" boot/pack_store.gd; echo "$(num) $(sum)" > "$LOCK"; echo "殼改成第 $(num) 代" ;;
  *) echo "用法：shell.sh check｜bump"; exit 2 ;;
esac
