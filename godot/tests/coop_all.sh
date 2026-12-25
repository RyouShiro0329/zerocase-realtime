#!/usr/bin/env bash
# 連線一起玩的整套檢查，約 2 分半：傳輸層（開房、轉送、直連、斷線重連），再開 2～4 個獨立的遊戲程序真的一起玩（tests/coop.sh）。只連本機的假資料庫。
# 用法：bash godot/tests/coop_all.sh   跟 run_all.sh 分開跑：這裡照真實時間走，機器太忙會不準。
set -uo pipefail
cd "$(dirname "$0")/.."
L="$(mktemp -d)"; trap 'rm -rf "$L"' EXIT
bash tools/fetch_addons.sh || exit 1
node tools/pack/bake.cjs > "$L/bake" 2>&1 || { echo "失敗 素材轉檔"; tail -5 "$L/bake"; exit 1; }
godot --headless --path . --import > /dev/null 2>&1
P="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
node tests/fake_rtdb.cjs "$P" > /dev/null & DB=$!; sleep 0.5
XDG_DATA_HOME="$L/data" timeout 120 godot --headless --path . -s tests/net.gd -- --db="http://127.0.0.1:$P" > "$L/net" 2>&1 & N=$!
for x in full:2 bite:2 gun:2 fall:2 bye:2 lost:2 away:2 hostaway:2 walk:4; do bash tests/coop.sh ${x%:*} ${x#*:} "$L/$x" > "$L/$x.out" 2>&1 & Z="${Z:-} $!"; done
wait $N $Z; kill $DB
F=0
grep -E "^(通過|失敗)|SCRIPT ERROR" "$L/net"; grep -q "^連線傳輸 全部通過" "$L/net" || { echo "失敗 傳輸層沒有跑到最後"; F=1; }
for x in full:2 bite:2 gun:2 fall:2 bye:2 lost:2 away:2 hostaway:2 walk:4; do
  echo; echo "== $x"; grep -hE "^(通過|失敗)" "$L/$x/p0" "$L/$x/p1"; tail -n +1 "$L/$x.out"; grep -q "全部通過" "$L/$x.out" || F=1
done
echo; [ $F = 0 ] && echo "連線 全部通過" || echo "連線 有測試失敗"
exit $F
