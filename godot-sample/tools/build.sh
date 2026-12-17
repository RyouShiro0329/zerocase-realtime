#!/usr/bin/env bash
# 匯出三種版本（網頁、Android APK、Windows）。成品放在倉庫外，不進倉庫。
# 需要：GODOT（Godot 4.8 執行檔）、ANDROID_HOME、簽章檔（ZC_KEYSTORE，另有同名 .txt 記 alias 與密碼）。
# 用法：bash tools/build.sh [輸出資料夾]   預設 ../../zc-godot-out
set -euo pipefail
cd "$(dirname "$0")/.."
GODOT="${GODOT:-/opt/godot/Godot_v4.8-stable_linux.x86_64}"
KS="${ZC_KEYSTORE:-/opt/zc-keys/zc-godot-sample.keystore}"
OUT="$(realpath -m "${1:-../../zc-godot-out}")"
[ -f "$KS" ] || { echo "找不到簽章檔 $KS：不准另外產生新的，先把原本那一把放回來（見 README）"; exit 1; }
. "${KS%.keystore}.txt"
# 版本代碼用 commit 數，之後每一版都比前一版大，才能覆蓋安裝
CODE="$(git rev-list --count HEAD)"
COMMIT="$(git rev-parse --short=7 HEAD)$(git diff --quiet HEAD -- . || echo '+改')"
printf '{"commit":"%s","time":"%s"}\n' "$COMMIT" "$(TZ=Asia/Taipei date '+%Y-%m-%d %H:%M')" > build_info.json
sed -i "s/^version\/code=.*/version\/code=$CODE/" export_presets.cfg
rm -rf "$OUT"; mkdir -p "$OUT/web" "$OUT/windows"
export GODOT_ANDROID_KEYSTORE_DEBUG_PATH="$KS" GODOT_ANDROID_KEYSTORE_DEBUG_USER="$alias" GODOT_ANDROID_KEYSTORE_DEBUG_PASSWORD="$password"
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless --export-release Web "$OUT/web/index.html"
"$GODOT" --headless --export-debug Android "$OUT/zerocase-godot-sample.apk"
"$GODOT" --headless --export-release Windows "$OUT/windows/zerocase-godot-sample.exe"
git checkout -- export_presets.cfg 2>/dev/null || true
echo "完成：$OUT（版本代碼 $CODE，$COMMIT）"
