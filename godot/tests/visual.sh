#!/usr/bin/env bash
# 畫面比對（做法取自往日餘暉）：固定畫面各拍一張，和 tests/golden/ 的基準圖比，不同的像素超過 0.5% 就提醒。
# 只提醒，不算測試失敗：內容還在搬，畫面本來就會改。看到提醒要去看 data/visual/ 的差異圖（桃紅色＝不同），確認是不是這次要改的。拍不到圖才算失敗。
# 畫面是故意改的、看過新圖沒問題：bash tests/visual.sh --update
set -uo pipefail
cd "$(dirname "$0")/.."
O=data/visual; G=tests/golden; mkdir -p $O $G; touch data/.gdignore tests/golden/.gdignore; rm -f $O/*
export XDG_DATA_HOME="$(mktemp -d)"; trap 'rm -rf "$XDG_DATA_HOME"' EXIT
shot() { local n=$1 sc=$2; shift 2; timeout 100 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --fixed-fps 30 --path . "res://game/$sc" -- "$@" --shot="$PWD/$O/$n.png" >/dev/null 2>&1; }
N="menu home 3f 2f 1f"
shot menu menu.tscn & shot home menu.tscn --home & shot 3f game.tscn --nofps --at=hotel_3f,20,13.5,180 & shot 2f game.tscn --nofps --at=hotel_2f,14,13.5,0 --open & shot 1f game.tscn --nofps --at=hotel_1f,6,19,90 & wait
R=0
for n in $N; do
  [ -s $O/$n.png ] || { echo "失敗 畫面 $n：沒有拍到"; R=1; continue; }
  [ "${1:-}" = --update ] && { cp $O/$n.png $G/$n.png; echo "更新 $n"; continue; }
  [ -f $G/$n.png ] || { echo "不同 畫面 $n：沒有基準圖"; continue; }
  P="$(godot --headless --path . -s tests/visual_diff.gd -- $G/$n.png $O/$n.png $O/$n.diff.png 2>&1 | awk '/^比對/{print $2}')"
  if awk -v p="$P" 'BEGIN{exit !(p ~ /^[0-9.]+$/ && p <= 0.005)}'; then echo "一致 畫面 $n"; else echo "不同 畫面 $n：不同的像素比例 $P（看 godot/$O/$n.diff.png）"; fi
done
exit $R
