#!/usr/bin/env bash
# 匯出實驗用 APK（套件 io.github.ryoushiro0329.zerocase.lab，跟正式版分開）。成品放在倉庫外。
# 簽章用正式簽章 /opt/zc-keys/zerocase-release.keystore（另有同名 .txt 記 alias 與密碼）；找不到就停，不准另外產生。
# 用法：bash godot-lab/build.sh [輸出檔]   預設 ../zc-lab-out/zerocase-lab.apk
set -euo pipefail
cd "$(dirname "$0")"
GODOT="${GODOT:-godot}"
KS="${ZC_KEYSTORE:-/opt/zc-keys/zerocase-release.keystore}"
A="${ANDROID_HOME:-/opt/android}"
OUT="$(realpath -m "${1:-../../zc-lab-out/zerocase-lab.apk}")"
[ -f "$KS" ] || { echo "找不到簽章檔 $KS：不准另外產生新的，從主人的雲端硬碟取回 zerocase-release-keystore.tar.gz"; exit 1; }
. "${KS%.keystore}.txt"
# 版本代碼：2026-01-01（UTC）起每 10 秒加 1，只增不減（同樣品），每一版都比前一版大才能覆蓋安裝
CODE="$(( ($(date -u +%s) - 1767225600) / 10 ))"
COMMIT="$(git rev-parse --short=7 HEAD)$(git diff --quiet HEAD -- . || echo '+改')"
printf '%s・%s\n' "$COMMIT" "$(TZ=Asia/Taipei date '+%m-%d %H:%M')" > build_info.txt
sed -i "s/^version\/code=.*/version\/code=$CODE/" export_presets.cfg
mkdir -p "$(dirname "$OUT")"
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH="$KS" GODOT_ANDROID_KEYSTORE_RELEASE_USER="$alias" GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="$password"
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless --export-release Android "$OUT" 2>&1 | grep -E "ERROR|WARNING" | grep -v "ALSA\|audio" || true
git checkout -- export_presets.cfg
rm -f build_info.txt
[ -f "$OUT" ] || { echo "匯出失敗"; exit 1; }
# 核對：簽章是正式那一把、套件名稱、版本代碼
CERT="$("$A"/build-tools/36.1.0/apksigner verify --print-certs "$OUT" | grep -m1 'SHA-256 digest' | awk '{print $NF}')"
[ "${CERT:0:8}" = "2cc34a50" ] || { echo "簽章不是正式那一把（$CERT）"; exit 1; }
"$A"/build-tools/36.1.0/aapt2 dump badging "$OUT" | grep -E "^package:" 
printf '%s・版本代碼 %s・%s\n' "$COMMIT" "$CODE" "$(TZ=Asia/Taipei date '+%Y-%m-%d %H:%M')" > "${OUT%.apk}.version.txt"   # 發布時放到網站上
echo "完成：$OUT（版本代碼 $CODE，$COMMIT，$(du -h "$OUT" | cut -f1)）"
