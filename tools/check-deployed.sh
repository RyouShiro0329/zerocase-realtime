#!/usr/bin/env bash
# 發布後核對：正式站的網頁裡有沒有這次的版本編號（commit 前 7 碼）。只讀網頁，不開瀏覽器、不寫任何東西。
# 用法：bash tools/check-deployed.sh <commit 前 7 碼> [網址] [最多等幾秒] [每幾秒試一次]
# 版本編號由 tools/build.cjs 寫進 index.html（「v版本・Build 號・前 7 碼」）。GitHub Pages 有快取，所以每次換一個查詢參數、重試到時間用完。
# 找到：結束碼 0。時間用完還是舊版或抓不到：結束碼 1，並印出最後看到的版本。
SHA="$1"; URL="${2:-https://ryoushiro0329.github.io/zerocase-realtime/}"; MAX="${3:-300}"; EVERY="${4:-15}"
if ! echo "$SHA" | grep -Eq '^[0-9a-f]{7}$' || ! echo "$MAX" | grep -Eq '^[0-9]+$' || ! echo "$EVERY" | grep -Eq '^[1-9][0-9]*$'; then echo "用法：bash tools/check-deployed.sh <commit 前 7 碼> [網址] [最多等幾秒] [每幾秒試一次]"; exit 2; fi
START=$(date +%s); N=0; SEEN="（抓不到網頁）"
while :; do
  N=$((N + 1))
  HTML="$(curl -fsSL --max-time 20 "$URL?check=$SHA-$N" 2>/dev/null)"
  if [ -n "$HTML" ]; then
    if echo "$HTML" | grep -q "・$SHA<"; then echo "正式站版本核對通過：$SHA（第 $N 次，$(( $(date +%s) - START )) 秒）"; exit 0; fi
    SEEN="$(echo "$HTML" | grep -oE 'v[0-9]+\.[0-9]+\.[0-9]+・Build [0-9]+・[0-9a-f]{7}' | head -1)"; SEEN="${SEEN:-（網頁裡找不到版本編號）}"
  fi
  if [ $(( $(date +%s) - START + EVERY )) -gt "$MAX" ]; then echo "正式站版本核對失敗：等了 $(( $(date +%s) - START )) 秒、試了 $N 次，要的是 $SHA，最後看到的是 $SEEN"; exit 1; fi
  sleep "$EVERY"
done
