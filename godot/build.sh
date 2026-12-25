#!/usr/bin/env bash
# 匯出正式 APK（套件 io.github.ryoushiro0329.zerocase）、內容包與簽章清單。成品放在倉庫外。
# APK 用正式簽章 /opt/zc-keys/zerocase-release.keystore（另有同名 .txt 記 alias 與密碼），清單用 /opt/zc-keys/zerocase-pack.key；
# 找不到就停，不准另外產生，從主人的雲端硬碟取回。
# 用法：bash godot/build.sh [輸出資料夾]   預設 ../zc-app-out（zerocase.apk、pack-<版本代碼>.pck、update.json、version.txt）
set -euo pipefail
cd "$(dirname "$0")"
export GODOT="${GODOT:-godot}"
KS="${ZC_KEYSTORE:-/opt/zc-keys/zerocase-release.keystore}"
PK="${ZC_PACK_KEY:-/opt/zc-keys/zerocase-pack.key}"
BT="${ANDROID_HOME:-/opt/android}/build-tools/36.1.0"
OUT="$(realpath -m "${1:-../../zc-app-out}")"
APK="$OUT/zerocase.apk"
die() { echo "$1"; exit 1; }
[ -f "$KS" ] || die "找不到簽章檔 $KS：不准另外產生新的，從主人的雲端硬碟取回 zerocase-release-keystore.tar.gz"
[ -f "$PK" ] || die "找不到內容包私鑰 $PK：不准另外產生新的，從主人的雲端硬碟取回 zerocase-pack-signing-key.tar.gz"
bash tools/fetch_addons.sh   # 直連用的外掛
bash tools/shell.sh check
node tools/pack/bake.cjs   # 素材（pack/）不進倉庫，從舊版的 world.js 重新讀出來；沒變就跳過
SHELL_N="$(sed -n 's/^const SHELL := \([0-9]*\).*/\1/p' boot/pack_store.gd)"
. "${KS%.keystore}.txt"
# 版本代碼：2026-01-01（UTC）起每 10 秒加 1，只增不減（同樣品），每一版都比前一版大才能覆蓋安裝
CODE="$(( ($(date -u +%s) - 1767225600) / 10 ))"
NAME="$(git rev-parse --short=7 HEAD)$([ -z "$(git status --porcelain -- . ../src ../data ../assets)" ] || echo '+改')"
mkdir -p "$OUT"; rm -f "$APK" "$OUT"/pack-*.pck "$OUT/update.json" "$OUT/version.txt"
KEEP="$(mktemp)"; cp export_presets.cfg "$KEEP"   # 不用 git checkout 還原：會把還沒 commit 的修改一起洗掉
trap 'cp "$KEEP" export_presets.cfg; rm -f build_info.json "$KEEP"' EXIT
printf '{"code":%s,"name":"%s"}\n' "$CODE" "$NAME" > build_info.json   # APK 和內容包裡都有，開機時拿來比新舊
sed -i "s/^version\/code=.*/version\/code=$CODE/" export_presets.cfg
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH="$KS" GODOT_ANDROID_KEYSTORE_RELEASE_USER="$alias" GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="$password"
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless --export-release Android "$APK" 2>&1 | grep -E "ERROR|WARNING" | grep -v "ALSA\|audio" || true
[ -s "$APK" ] || die "APK 匯出失敗"
PCK="$OUT/pack-$CODE.pck"
"$GODOT" --headless --export-pack Android "$PCK" 2>&1 | grep -E "ERROR|WARNING" | grep -v "ALSA\|audio" || true
[ -s "$PCK" ] || die "內容包匯出失敗"
bash tools/manifest.sh "$PCK" "$CODE" "$NAME" "$SHELL_N" "$PK" "$OUT/update.json"
# 核對：APK 是正式簽章、有網路權限、版本代碼對；清單用殼內建的公鑰驗得過、內容包對得上
CERT="$("$BT"/apksigner verify --print-certs "$APK" | grep -m1 'SHA-256 digest' | awk '{print $NF}')"
[ "${CERT:0:8}" = "2cc34a50" ] || die "簽章不是正式那一把（$CERT）"
BADGE="$("$BT"/aapt2 dump badging "$APK")"
grep -q "name='io.github.ryoushiro0329.zerocase' versionCode='$CODE'" <<< "$BADGE" || die "套件名稱或版本代碼不對"
grep -q "uses-permission: name='android.permission.INTERNET'" <<< "$BADGE" || die "APK 沒有網路權限，不能檢查更新"
grep -q 'lib/arm64-v8a/libwebrtc_native' <<< "$(unzip -l "$APK")" || die "APK 裡沒有直連用的外掛"
bash tools/verify.sh "$OUT/update.json" "$PCK"
printf '%s・版本代碼 %s・%s\n' "$NAME" "$CODE" "$(TZ=Asia/Taipei date '+%Y-%m-%d %H:%M')" > "$OUT/version.txt"
echo "完成：$NAME，版本代碼 $CODE，APK $(du -h "$APK" | cut -f1)，內容包 $(du -h "$PCK" | cut -f1)（$OUT）"
