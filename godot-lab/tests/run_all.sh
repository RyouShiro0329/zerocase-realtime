#!/usr/bin/env bash
# Godot 部分的整套檢查，約 1 分鐘。用法：bash godot-lab/tests/run_all.sh   需要 godot 4.8、xvfb-run、python3、openssl
# 一、殼有沒有改過　二、內容包規則　三、更新實際開機　四、手指點按　五、打光與手電筒　六、畫面比對（只提醒）
# 做法取自往日餘暉的 tests/run_all.sh。測不到：安卓實機、觸控手感、幀率（待主人實機驗收）。
set -uo pipefail
cd "$(dirname "$0")/.."
L="$(mktemp -d)"; FAIL=0; SRV=
trap '[ -n "$SRV" ] && kill $SRV; rm -rf "$L"' EXIT
godot --headless --path . --import > "$L/import" 2>&1
grep -qE "SCRIPT ERROR|Parse Error" "$L/import" && { echo "失敗 匯入有程式錯誤"; grep -A1 -E "SCRIPT ERROR|Parse Error" "$L/import" | head; FAIL=1; }
gl() { local n=$1; shift; XDG_DATA_HOME="$L/data-$n" timeout 200 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --path . "$@" > "$L/$n" 2>&1; }
mkdir "$L/site"; PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
python3 -m http.server "$PORT" --bind 127.0.0.1 -d "$L/site" >/dev/null 2>&1 & SRV=$!
bash tests/update-e2e.sh > "$L/e2e" 2>&1 & A=$!
gl tap -s tests/tap.gd -- --site="$L/site" --update-base="http://127.0.0.1:$PORT/" & B=$!
gl sweep res://flashlight/main.tscn -- --sweep --step=45 --out="$L/sweep.csv" & C=$!
gl check res://lighting/main.tscn -- --check & D=$!
bash tools/shell.sh check > "$L/shell" 2>&1 || FAIL=1
godot --headless --path . -s tests/checks.gd > "$L/rules" 2>&1
wait $A $B $C $D
bash tests/visual.sh > "$L/visual" 2>&1 || FAIL=1
part() { echo; echo "== $1"; grep -E "${3:-^(通過|失敗|規則檢查|更新實際開機|點按)|SCRIPT ERROR|Parse Error}" "$L/$2"; }
must() { grep -q "$2" "$L/$1" && ! grep -qE "SCRIPT ERROR|Parse Error" "$L/$1" || { echo "失敗 $1 沒有跑到最後或有錯誤"; tail -4 "$L/$1"; FAIL=1; }; }
part "一、殼" shell .
part "二、內容包規則" rules; must rules "^規則檢查 全部通過"
part "三、更新實際開機" e2e; must e2e "^更新實際開機 全部通過"
part "四、手指點按" tap; must tap "^點按 全部通過"
part "五、手電筒（每 45 度）" sweep "不亮|亮"; must sweep "不亮 0"
part "五、打光" check "^CHECK"; must check "^CHECK 疊加比"
part "六、畫面比對（不同只是提醒）" visual .
echo; [ $FAIL = 0 ] && echo "全部通過" || echo "有測試失敗"
exit $FAIL
