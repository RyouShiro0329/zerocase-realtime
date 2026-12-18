#!/usr/bin/env bash
# 發布實驗 APK 與首頁到成品倉庫 RyouShiro0329/zerocase-play（GitHub Pages：main 分支根目錄）。
# 主人 2026-12-18 決定：這個成品倉庫每次發布只留最新一個 commit，可以強制推送到 main。
# 只限這個成品倉庫；其他倉庫一律不准強制推送。倉庫位址寫死在這裡，不吃參數。
# 用法：先 bash godot-lab/build.sh，再 bash godot-lab/publish.sh [APK 路徑]
set -euo pipefail
cd "$(dirname "$0")"
REPO="https://github.com/RyouShiro0329/zerocase-play"
SITE="https://ryoushiro0329.github.io/zerocase-play"
APK="$(realpath -m "${1:-../../zc-lab-out/zerocase-lab.apk}")"
VER="${APK%.apk}.version.txt"
[ -f "$APK" ] && [ -f "$VER" ] || { echo "找不到 $APK 或 $VER：先跑 build.sh"; exit 1; }
MAX=$((80 * 1024 * 1024))   # GitHub 單檔上限 100 MB，留餘裕
[ "$(stat -c %s "$APK")" -lt "$MAX" ] || { echo "APK 超過 80 MB，停止"; exit 1; }
CERT="$("${ANDROID_HOME:-/opt/android}"/build-tools/36.1.0/apksigner verify --print-certs "$APK" 2>/dev/null | grep -m1 'SHA-256 digest' | awk '{print $NF}')"
[ "${CERT:0:8}" = "2cc34a50" ] || { echo "APK 不是正式簽章，停止"; exit 1; }
ST="$(mktemp -d)"
trap 'rm -rf "$ST"' EXIT
mkdir -p "$ST/lab"
cp site/index.html site/README.md "$ST/"
touch "$ST/.nojekyll"
cp "$APK" "$ST/lab/zerocase-lab.apk"
cp "$VER" "$ST/lab/version.txt"
V="$(cat "$VER")"
cd "$ST"
git init -q -b main
git add -A
git -c user.name="$(git -C "$OLDPWD" log -1 --format=%an)" -c user.email="$(git -C "$OLDPWD" log -1 --format=%ae)" commit -q -m "發布：實驗 APK（$V）"
git push -q --force "$REPO" main:main
echo "已推送（只留一個 commit）：$V"
# 等網站更新：讀網站上的 version.txt，跟這次的一樣才算完成（最多約 5 分鐘）
for i in $(seq 1 30); do
  if [ "$(curl -fsS "$SITE/lab/version.txt?t=$(date +%s)" 2>/dev/null)" = "$V" ]; then echo "網站已更新：$SITE/"; exit 0; fi
  sleep 10
done
echo "網站 5 分鐘內沒有更新到這一版，請到倉庫的 Actions 看「pages build and deployment」"; exit 1
