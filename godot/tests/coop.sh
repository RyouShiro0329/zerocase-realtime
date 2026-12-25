#!/usr/bin/env bash
# 連線一起玩的自動測試：開幾個獨立的遊戲程序，連到本機的假資料庫，真的走一遍。用法：bash tests/coop.sh <計畫> <幾個人> <輸出資料夾> [其他參數]
# 計畫：night 一起過夜（3 人）、back 存檔與接回角色（3 人）、bunk 搶床位（3 人）、full 各種規則、bite 感染者咬隊友、gun 開槍揮擊開門、fall 全隊倒下、away 隊友切到背景 30 秒、hostaway 房主切到背景 20 秒、walk 走完全程、lost 房主突然不見、bye 房主離開。--db= 換成別的資料庫就不開假的。
set -uo pipefail
cd "$(dirname "$0")/.."
PLAN=$1; N=$2; L=$3; shift 3
rm -rf "$L"; mkdir -p "$L/x"
DB=
if ! [[ " $* " == *" --db="* ]]; then
  P="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
  node tests/fake_rtdb.cjs "$P" > "$L/db" 2>&1 & DB=$!
  set -- "$@" "--db=http://127.0.0.1:$P"; sleep 0.5
fi
CMD=(godot --headless); [ "$PLAN" = look ] && CMD=(xvfb-run -a -s "-screen 0 1600x720x24" godot --rendering-driver opengl3 --resolution 1600x720)   # 截圖要真的畫
PID=()
for i in $(seq 0 $((N - 1))); do
  XDG_DATA_HOME="$L/data$i" timeout -k 5 "${T:-420}" stdbuf -oL "${CMD[@]}" --audio-driver Dummy --path . -s tests/coop.gd -- --plan="$PLAN" --n="$N" --who="$i" --dir="$L/x" "$@" > "$L/p$i" 2>&1 & PID+=($!)
done
( while kill -0 "${PID[0]}" 2>/dev/null || kill -0 "${PID[1]}" 2>/dev/null; do
    [ -f "$L/x/kill" ] && { kill -9 "$(cat "$L/x/kill")"; rm "$L/x/kill"; }
    [ -f "$L/x/sleep" ] && { K="$(cat "$L/x/sleep")"; rm "$L/x/sleep"; kill -STOP "$K"; sleep $([ "$PLAN" = hostaway ] && echo 20 || echo 30); kill -CONT "$K"; }
    sleep 0.3
  done ) & W=$!
F=0
for i in "${!PID[@]}"; do
  wait "${PID[$i]}"
  [ "$PLAN" = lost ] && [ "$i" = 0 ] && continue
  if ! grep -q "^一起玩 全部通過" "$L/p$i" || grep -qE "SCRIPT ERROR|^失敗" "$L/p$i"; then echo "失敗 $PLAN 第 $((i + 1)) 個人"; grep -E "^失敗|SCRIPT ERROR" -A2 "$L/p$i" | head -8; tail -2 "$L/p$i"; F=1; fi
done
kill $W 2>/dev/null
if [ -n "$DB" ]; then
  LEFT="$(curl -s "http://127.0.0.1:$P/__log" | python3 -c "import sys,json; print(json.dumps(json.load(sys.stdin)[\"root\"]))")"   # 大家都離開以後資料庫要是空的（房主被殺掉的那一局除外：等他下次打開 App 再清）
  [ "$PLAN" = lost ] || { [ "$LEFT" = "{}" ]; } || { echo "失敗 資料庫沒有清乾淨：${LEFT:0:300}"; F=1; }
  kill $DB
fi
[ $F = 0 ] && echo "一起玩（$PLAN，$N 人） 全部通過"
exit $F
