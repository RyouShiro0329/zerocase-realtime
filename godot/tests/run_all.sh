#!/usr/bin/env bash
# Godot 版的整套檢查，約 1 分半。用法：bash godot/tests/run_all.sh   需要 godot 4.8、xvfb-run、python3、openssl、node（先在倉庫根目錄 npm ci）
# 零、素材　一、殼有沒有改過　二、內容包規則　三、遊戲規則（碰撞、走得到、文字）、搜索與背包、戰鬥、過日子（時間、飢渴、休息、卡彈）、屬性與升級（都和網頁版比對）　四、更新實際開機　五、手指點按　六、自動打完全程、搜索點的亮光看不看得到　七、畫面比對（只提醒）
# 連線一起玩另外跑：bash godot/tests/coop_all.sh
# 測不到：安卓實機、觸控手感、幀率（待主人實機驗收）。
set -uo pipefail
cd "$(dirname "$0")/.."
L="$(mktemp -d)"; FAIL=0; SRV=
trap '[ -n "$SRV" ] && kill $SRV; rm -rf "$L"' EXIT
bash tools/fetch_addons.sh || exit 1
node tools/pack/bake.cjs > "$L/bake" 2>&1 || { echo "失敗 素材轉檔"; tail -5 "$L/bake"; exit 1; }
godot --headless --path . --import > "$L/import" 2>&1
grep -qE "SCRIPT ERROR|Parse Error|SHADER ERROR" "$L/import" && { echo "失敗 匯入有程式錯誤"; grep -A1 -E "SCRIPT ERROR|Parse Error|SHADER ERROR" "$L/import" | head; FAIL=1; }
mkdir "$L/site"; PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
python3 -m http.server "$PORT" --bind 127.0.0.1 -d "$L/site" >/dev/null 2>&1 & SRV=$!
bash tests/update-e2e.sh > "$L/e2e" 2>&1 & A=$!
XDG_DATA_HOME="$L/data-tap" timeout 240 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --path . -s tests/tap.gd -- --site="$L/site" --update-base="http://127.0.0.1:$PORT/" > "$L/tap" 2>&1 & B=$!
XDG_DATA_HOME="$L/data-tap2" timeout 240 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --path . -s tests/tap.gd -- --life > "$L/tap2" 2>&1 & T=$!
godot --headless --path . -s tests/rules.gd > "$L/game" 2>&1 & C=$!
node tests/bag_ops.cjs "$L/ops.json" > "$L/loot" 2>&1; godot --headless --path . -s tests/loot.gd -- --ops="$L/ops.json" >> "$L/loot" 2>&1 & D=$!
(node tests/life_ops.cjs "$L/life.json" > "$L/life" 2>&1; godot --headless --path . -s tests/life.gd -- --ops="$L/life.json" >> "$L/life" 2>&1) & E=$!
(node tests/grow_ops.cjs "$L/grow.json" > "$L/grow" 2>&1; godot --headless --path . -s tests/grow.gd -- --ops="$L/grow.json" >> "$L/grow" 2>&1) & W=$!
node tests/fight_ops.cjs "$L/fight.json" > "$L/fight" 2>&1; godot --headless --path . -s tests/fight.gd -- --ops="$L/fight.json" >> "$L/fight" 2>&1
bash tools/shell.sh check > "$L/shell" 2>&1 || FAIL=1
godot --headless --path . -s tests/checks.gd > "$L/rules" 2>&1
XDG_DATA_HOME="$L/data-walk" timeout 120 godot --headless --fixed-fps 30 --path . -s tests/walk.gd > "$L/walk" 2>&1
for f in hotel_3f hotel_2f hotel_1f; do XDG_DATA_HOME="$L/data-$f" timeout 200 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --fixed-fps 30 --path . -s tests/seen.gd -- $f > "$L/seen-$f" 2>&1 & Z="${Z:-} $!"; done; wait $Z
bash tests/visual.sh > "$L/visual" 2>&1 || FAIL=1
wait $A $B $C $D $E $T $W
BAD="SCRIPT ERROR|Parse Error|SHADER ERROR"
part() { echo; echo "== $1"; grep -E "${3:-^(通過|失敗|規則檢查|遊戲規則|更新實際開機|點按|走完全程|搜索與背包|戰鬥規則|過日子|屬性與升級|看得到)|$BAD}" "$L/$2"; }
must() { grep -q "$2" "$L/$1" && ! grep -qE "$BAD" "$L/$1" || { echo "失敗 $1 沒有跑到最後或有錯誤"; tail -4 "$L/$1"; FAIL=1; }; }
part "一、殼" shell .
part "二、內容包規則" rules; must rules "^規則檢查 全部通過"
part "三、遊戲規則" game; must game "^遊戲規則 全部通過"
part "三之二、搜索、背包、存檔" loot; must loot "^搜索與背包 全部通過"
part "三之三、戰鬥" fight; must fight "^戰鬥規則 全部通過"
part "三之四、時間、疲勞、飢渴、休息、卡彈" life; must life "^過日子 全部通過"
part "三之五、屬性、升級、建立倖存者" grow; must grow "^屬性與升級 全部通過"
part "四、更新實際開機" e2e; must e2e "^更新實際開機 全部通過"
part "五、手指點按" tap; must tap "^點按 全部通過"
part "五之二、手指點按：卡彈、改裝、保養、喝水、休息" tap2; must tap2 "^點按 全部通過"
part "六、自動打完全程" walk; must walk "^走完全程 全部通過"
for f in hotel_3f hotel_2f hotel_1f; do part "六之二、看得到嗎 $f" seen-$f; must seen-$f "^看得到 全部通過"; done
part "七、畫面比對（不同只是提醒）" visual .
echo; [ $FAIL = 0 ] && echo "全部通過" || echo "有測試失敗"
exit $FAIL
