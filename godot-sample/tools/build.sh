#!/usr/bin/env bash
# 匯出三種版本（網頁、Android APK、Windows）。成品放在倉庫外，不進倉庫。
# 需要：GODOT（Godot 4.8 執行檔）、ANDROID_HOME、簽章檔（ZC_KEYSTORE，另有同名 .txt 記 alias 與密碼）。
# 用法：bash tools/build.sh [輸出資料夾]   預設 ../../zc-godot-out
set -euo pipefail
cd "$(dirname "$0")/.."
bash tools/fetch_addons.sh
[ -f pack/room.json ] && [ -z "${ZC_REBAKE:-}" ] || node tools/pack/bake.cjs pack   # 素材包（從即時版取出早餐廳與人物）；ZC_REBAKE=1 強制重做
GODOT="${GODOT:-/opt/godot/Godot_v4.8-stable_linux.x86_64}"
KS="${ZC_KEYSTORE:-/opt/zc-keys/zc-godot-sample.keystore}"
ANDROID_HOME_DIR="${ANDROID_HOME:-/opt/android}"
OUT="$(realpath -m "${1:-../../zc-godot-out}")"
[ -f "$KS" ] || { echo "找不到簽章檔 $KS：不准另外產生新的，先把原本那一把放回來（見 README）"; exit 1; }
. "${KS%.keystore}.txt"
# 版本代碼：從 2026-01-01（UTC）起算過了幾個 10 秒，只增不減（換分支、重寫紀錄都不會變小），每一版都比前一版大才能覆蓋安裝。
# 安卓的上限是 2100000000，照這個算法約 665 年後才會碰到；超過就停下來。
CODE="$(( ($(date -u +%s) - 1767225600) / 10 ))"
[ "$CODE" -gt 354 ] && [ "$CODE" -le 2100000000 ] || { echo "版本代碼 $CODE 不在 355～2100000000 之間，停止"; exit 1; }
COMMIT="$(git rev-parse --short=7 HEAD)$(git diff --quiet HEAD -- . || echo '+改')"
NOW="$(TZ=Asia/Taipei date '+%Y-%m-%d %H:%M')"
printf '{"commit":"%s","time":"%s","code":%d}\n' "$COMMIT" "$NOW" "$CODE" > build_info.json
printf '{"code":%d,"commit":"%s","time":"%s"}\n' "$CODE" "$COMMIT" "$NOW" > "$OUT.version.json"   # 發布時放到網站上給 APK 檢查
sed -i "s/^version\/code=.*/version\/code=$CODE/" export_presets.cfg
rm -rf "$OUT"; mkdir -p "$OUT/web" "$OUT/windows"
export GODOT_ANDROID_KEYSTORE_DEBUG_PATH="$KS" GODOT_ANDROID_KEYSTORE_DEBUG_USER="$alias" GODOT_ANDROID_KEYSTORE_DEBUG_PASSWORD="$password"
"$GODOT" --headless --import >/dev/null 2>&1 || true
"$GODOT" --headless --export-release Web "$OUT/web/index.html"
# 網頁外殼：標明語言、關閉自動翻譯（Chrome 會把「病例」翻成「案例」），加上直拿時的轉橫提示與全螢幕按鈕
python3 - "$OUT/web/index.html" tools/site/play-extra.html <<'PY'
import sys
p, extra = sys.argv[1], open(sys.argv[2], encoding='utf8').read()
s = open(p, encoding='utf8').read()
for a, b in [('<html lang="en">', '<html lang="zh-Hant-TW" translate="no">'),
             ('<meta charset="utf-8">', '<meta charset="utf-8">\n\t\t<meta name="google" content="notranslate">'),
             ('<meta name="viewport" content="width=device-width, user-scalable=no, initial-scale=1.0">', '<meta name="viewport" content="width=device-width, user-scalable=no, initial-scale=1.0, viewport-fit=cover">'),
             ('</body>', extra + '\n\t</body>')]:
    assert s.count(a) == 1, '網頁外殼找不到：' + a
    s = s.replace(a, b)
open(p, 'w', encoding='utf8').write(s)
PY
"$GODOT" --headless --export-debug Android "$OUT/zerocase-godot-sample.apk"
# 直接看 APK 的 manifest：沒有網路權限就連不了線（匯出設定寫了不代表真的有）
PERMS="$("$ANDROID_HOME_DIR"/build-tools/36.1.0/aapt2 dump permissions "$OUT/zerocase-godot-sample.apk" 2>/dev/null)"
for P in android.permission.INTERNET android.permission.ACCESS_NETWORK_STATE; do
  echo "$PERMS" | grep -q "name='$P'" || { echo "APK 的 manifest 沒有 $P"; exit 1; }
done
"$GODOT" --headless --export-release Windows "$OUT/windows/zerocase-godot-sample.exe"
git checkout -- export_presets.cfg 2>/dev/null || true
echo "完成：$OUT（版本代碼 $CODE，$COMMIT）"
