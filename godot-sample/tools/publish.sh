#!/usr/bin/env bash
# 匯出並發布到成品倉庫 RyouShiro0329/zerocase-godot-sample（只放成品）：
#   網頁版 → main 分支（GitHub Pages），每次只留最新一個 commit（強制覆蓋，主人 2026-12-18 指定只保留最新一版）
#   APK、Windows 版 → Releases 的固定標籤 sample，下載連結永遠相同
# 用法：bash tools/publish.sh    需要先 commit（成品上會標 commit）
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=RyouShiro0329/zerocase-godot-sample
SITE_REPO="${ZC_SITE_REPO:-/home/user/zerocase-godot-sample}"
OUT="$(realpath -m ../../zc-godot-out)"
git diff --quiet HEAD -- . || { echo "godot-sample/ 有還沒 commit 的修改，先 commit"; exit 1; }
[ -d "$SITE_REPO/.git" ] || { echo "找不到成品倉庫的 clone：$SITE_REPO"; exit 1; }
bash tools/build.sh "$OUT"
COMMIT="$(git rev-parse --short=7 HEAD)"; CODE="$(git rev-list --count HEAD)"; NOW="$(TZ=Asia/Taipei date '+%Y-%m-%d %H:%M')"
APK="$OUT/zerocase-godot-sample.apk"; WIN="$OUT/zerocase-godot-sample-windows.zip"
(cd "$OUT/windows" && zip -q -j "$WIN" zerocase-godot-sample.exe)
mb() { awk -v b="$(stat -c %s "$1")" 'BEGIN{printf "%.1f", b/1048576}'; }
WEBMB="$(du -sb "$OUT/web" | awk '{printf "%.1f", $1/1048576}')"

# --- 網頁（Pages）---
SITE="$(mktemp -d)"; mkdir -p "$SITE/play"; cp -r "$OUT/web/." "$SITE/play/"; touch "$SITE/.nojekyll"
sed -e "s/@COMMIT@/$COMMIT/g" -e "s/@CODE@/$CODE/g" -e "s/@NOW@/$NOW/g" -e "s/@WEBMB@/$WEBMB/g" \
    -e "s/@APKMB@/$(mb "$APK")/g" -e "s/@WINMB@/$(mb "$WIN")/g" tools/site/index.html > "$SITE/index.html"
cp tools/site/README.md "$SITE/README.md"
G="git -C $SITE_REPO"
$G checkout -q --orphan publish-tmp 2>/dev/null || $G checkout -q publish-tmp
$G rm -rfq --cached . 2>/dev/null || true
find "$SITE_REPO" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -r "$SITE/." "$SITE_REPO/"
$G add -A
$G commit -q -m "成品：樣品 $COMMIT（版本代碼 $CODE，$NOW）"
$G branch -M main
$G push -q --force -u origin main
SHA="$($G rev-parse HEAD)"

# --- Releases（固定標籤 sample）---
RID="$(gh api "repos/$REPO/releases/tags/sample" --jq .id 2>/dev/null || true)"
BODY="Godot 樣品的 Android APK 與 Windows 版（評估用）。目前：commit $COMMIT，版本代碼 $CODE，$NOW。每次更新會換掉這裡的檔案，下載連結不變。"
if [ -z "$RID" ]; then
  RID="$(gh api -X POST "repos/$REPO/releases" -f tag_name=sample -f target_commitish="$SHA" -f name="樣品下載" -f body="$BODY" --jq .id)"
else
  gh api -X PATCH "repos/$REPO/git/refs/tags/sample" -f sha="$SHA" -F force=true >/dev/null
  gh api -X PATCH "repos/$REPO/releases/$RID" -f body="$BODY" >/dev/null
  for A in $(gh api "repos/$REPO/releases/$RID/assets" --jq '.[].id'); do gh api -X DELETE "repos/$REPO/releases/assets/$A"; done
fi
gh api -X POST "https://uploads.github.com/repos/$REPO/releases/$RID/assets?name=zerocase-godot-sample.apk" -H "Content-Type: application/vnd.android.package-archive" --input "$APK" --jq .browser_download_url
gh api -X POST "https://uploads.github.com/repos/$REPO/releases/$RID/assets?name=zerocase-godot-sample-windows.zip" -H "Content-Type: application/zip" --input "$WIN" --jq .browser_download_url
echo "發布完成：$COMMIT（版本代碼 $CODE）"
