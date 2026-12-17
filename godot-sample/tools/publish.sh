#!/usr/bin/env bash
# 匯出並發布到成品倉庫 RyouShiro0329/zerocase-godot-sample（只放成品）：
#   Godot 網頁版（play/）與現有網頁技術的對照場景（web/）→ main 分支（GitHub Pages），每次只留最新一個 commit（強制覆蓋，主人 2026-12-18 指定只保留最新一版）
#   APK、Windows 版（zip）→ 同一個 Pages 網站的根目錄，下載連結永遠相同（主人 2026-12-18 改定；這個環境不准建立 Release）
#   單檔超過 80 MB 會停下來，不發布
# 用法：bash tools/publish.sh    需要先 commit（成品上會標 commit）
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=RyouShiro0329/zerocase-godot-sample
SITE_REPO="${ZC_SITE_REPO:-/home/user/zerocase-godot-sample}"
OUT="$(realpath -m ../../zc-godot-out)"
git diff --quiet HEAD -- . || { echo "godot-sample/ 有還沒 commit 的修改，先 commit"; exit 1; }
[ -d "$SITE_REPO/.git" ] || { echo "找不到成品倉庫的 clone：$SITE_REPO"; exit 1; }
bash tools/build.sh "$OUT"
COMMIT="$(git rev-parse --short=7 HEAD)"; CODE="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["code"])' "$OUT.version.json")"; NOW="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["time"])' "$OUT.version.json")"
# 網站上目前的版本代碼：新的一定要比它大，不然手機上的 APK 不會提示更新（也裝不上去）
OLD="$(curl -sS --max-time 10 "https://ryoushiro0329.github.io/zerocase-godot-sample/version.json" 2>/dev/null | python3 -c 'import json,sys;print(json.load(sys.stdin)["code"])' 2>/dev/null || echo 0)"
[ "$CODE" -gt "$OLD" ] || { echo "版本代碼 $CODE 沒有比網站上的 $OLD 大，停止"; exit 1; }
APK="$OUT/zerocase-godot-sample.apk"; WIN="$OUT/zerocase-godot-sample-windows.zip"
rm -f "$WIN"; (cd "$OUT/windows" && zip -q -j "$WIN" ./*)   # 執行檔和外掛的 DLL 要放在一起
mb() { awk -v b="$(stat -c %s "$1")" 'BEGIN{printf "%.1f", b/1048576}'; }
WEBMB="$(du -sb "$OUT/web" | awk '{printf "%.1f", $1/1048576}')"

# --- 網頁（Pages）---
SITE="$(mktemp -d)"; mkdir -p "$SITE/play"; cp -r "$OUT/web/." "$SITE/play/"; touch "$SITE/.nojekyll"
ZC_COMMIT="$COMMIT" node tools/webtest-build.cjs "$SITE/web" >/dev/null   # 現有網頁技術的對照場景
WTMB="$(du -sb "$SITE/web" | awk '{printf "%.1f", $1/1048576}')"
sed -e "s/@COMMIT@/$COMMIT/g" -e "s/@CODE@/$CODE/g" -e "s/@NOW@/$NOW/g" -e "s/@WEBMB@/$WEBMB/g" -e "s/@WTMB@/$WTMB/g" \
    -e "s/@APKMB@/$(mb "$APK")/g" -e "s/@WINMB@/$(mb "$WIN")/g" tools/site/index.html > "$SITE/index.html"
cp tools/site/README.md "$SITE/README.md"
cp "$APK" "$WIN" "$SITE/"; cp "$OUT.version.json" "$SITE/version.json"
BIG="$(find "$SITE" -type f -size +80M)"
[ -z "$BIG" ] || { echo "有單檔超過 80 MB，先停下來回報主人，不發布：$BIG"; exit 1; }
G="git -C $SITE_REPO"
$G checkout -q --orphan publish-tmp 2>/dev/null || $G checkout -q publish-tmp
$G rm -rfq --cached . 2>/dev/null || true
find "$SITE_REPO" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -r "$SITE/." "$SITE_REPO/"
$G add -A
$G commit -q -m "成品：樣品 $COMMIT（版本代碼 $CODE，$NOW）"
$G branch -M main
$G push -q --force -u origin main

echo "發布完成：$COMMIT（版本代碼 $CODE）"
