#!/usr/bin/env bash
# 發布實驗 APK、內容包與首頁到成品倉庫 RyouShiro0329/zerocase-play（GitHub Pages：main 分支根目錄）。
# 主人 2026-12-18 決定：這個成品倉庫每次發布只留最新一個 commit，可以強制推送到 main。
# 只限這個成品倉庫；其他倉庫一律不准強制推送。倉庫位址寫死在這裡，不吃參數。
# 用法：先 commit，再 bash godot-lab/build.sh，再 bash godot-lab/publish.sh
set -euo pipefail
cd "$(dirname "$0")"
REPO="https://github.com/RyouShiro0329/zerocase-play"
SITE="https://ryoushiro0329.github.io/zerocase-play"
OUT="$(realpath -m ../../zc-lab-out)"
die() { echo "$1"; exit 1; }
[ -f "$OUT/version.txt" ] || die "找不到 $OUT/version.txt：先跑 build.sh"
V="$(cat "$OUT/version.txt")"
[[ "$V" != *+改* ]] || die "這份成品含有還沒 commit 的修改：先 commit 再重新建置"
CODE="$(sed -n 's/.*版本代碼 \([0-9]*\).*/\1/p' <<< "$V")"
APK="$OUT/zerocase-lab.apk"; PCK="$OUT/pack-$CODE.pck"
MAX=$((80 * 1024 * 1024))   # GitHub 單檔上限 100 MB，留餘裕
for f in "$APK" "$PCK"; do [ "$(stat -c %s "$f")" -lt "$MAX" ] || die "$f 超過 80 MB，停止"; done
CERT="$("${ANDROID_HOME:-/opt/android}"/build-tools/36.1.0/apksigner verify --print-certs "$APK" 2>/dev/null | grep -m1 'SHA-256 digest' | awk '{print $NF}')"
[ "${CERT:0:8}" = "2cc34a50" ] || die "APK 不是正式簽章，停止"
bash tools/verify.sh "$OUT/update.json" "$PCK"
OLD="$(curl -fsS "$SITE/lab/version.txt?t=$(date +%s)" | sed -n 's/.*版本代碼 \([0-9]*\).*/\1/p')" || die "讀不到網站上的版本，停止"
[ "$CODE" -gt "${OLD:-0}" ] || die "版本代碼 $CODE 沒有比網站上的 $OLD 大，手機不會更新，停止"
ST="$(mktemp -d)"
trap 'rm -rf "$ST"' EXIT
mkdir -p "$ST/lab"
cp site/index.html site/README.md "$ST/"
touch "$ST/.nojekyll"
cp "$APK" "$PCK" "$OUT/update.json" "$OUT/version.txt" "$ST/lab/"
AN="$(git log -1 --format=%an)"; AE="$(git log -1 --format=%ae)"
G=(git -C "$ST")
"${G[@]}" init -q -b main
"${G[@]}" add -A
"${G[@]}" -c user.name="$AN" -c user.email="$AE" commit -q -m "發布：實驗 APK 與內容包（$V）"
"${G[@]}" push -q --force "$REPO" main:main
echo "已推送（只留一個 commit）：$V"
# 等網站更新（最多約 5 分鐘），再把網站上的清單與內容包抓下來，照手機的做法核對一次
for i in $(seq 1 30); do
  if [ "$(curl -fsS "$SITE/lab/version.txt?t=$(date +%s)" 2>/dev/null)" = "$V" ]; then
    curl -fsS "$SITE/lab/update.json?t=$(date +%s)" -o "$ST/live.json"
    curl -fsS "$SITE/lab/pack-$CODE.pck" -o "$ST/live.pck"
    bash tools/verify.sh "$ST/live.json" "$ST/live.pck"
    cmp "$ST/live.json" "$OUT/update.json" || die "網站上的清單不是這一版"
    echo "網站已更新：$SITE/"; exit 0
  fi
  sleep 10
done
die "網站 5 分鐘內沒有更新到這一版，請到倉庫的 Actions 看「pages build and deployment」"
