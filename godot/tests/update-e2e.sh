#!/usr/bin/env bash
# 遊戲內更新從頭到尾跑一次：用匯出的舊版當成「裝在手機上的 App」，本機開假網站放新版，看它下載、驗簽章、掛上去、開起來是不是新版。
# 做法參考往日餘暉的 tests/update-e2e.sh、update-download.sh。安卓沒辦法自動測，改用同版本的 Linux 正式範本，跑同一個「安卓用」內容包。
# 全部在暫存資料夾做，換成測試用的鑰匙與專案名稱，不碰正式私鑰、工作目錄與本機存檔。
# 用法：bash tests/update-e2e.sh   需要 Linux 匯出範本（沒有就自動抓，約 10 秒），抓不到算失敗，不略過
set -uo pipefail
cd "$(dirname "$0")/.."
GODOT="${GODOT:-godot}"
VER="$("$GODOT" --version | cut -d. -f1-2)"
T="${ZC_LINUX_TEMPLATE:-$HOME/.cache/zc-godot/$VER/linux_release.x86_64}"
[ -s "$T" ] || python3 tools/fetch_template.py "$VER" linux_release.x86_64 "$T" || { echo "失敗 抓不到 Linux 匯出範本"; exit 1; }
W="$(mktemp -d)"; FAIL=0; SRV=
trap '[ -n "$SRV" ] && kill $SRV; rm -rf "$W"' EXIT
export XDG_DATA_HOME="$W/data" XDG_CACHE_HOME="$W/cache"
P="$W/data/zc-e2e/packs"
SHELL_N="$(sed -n 's/^const SHELL := \([0-9]*\).*/\1/p' boot/pack_store.gd)"
openssl genrsa -out "$W/key" 2048 2>/dev/null
openssl genrsa -out "$W/other" 2048 2>/dev/null

make() {   # 名稱 版本代碼：專案副本 → 內容包。新版多一個舊版沒有的類別，選單會印出來
  local d="$W/src-$1"
  mkdir -p "$d"
  tar -c --exclude=./.godot --exclude=./site --exclude=./tests --exclude=./tools . | tar -x -C "$d"
  { echo 'extends RefCounted'; echo 'const PEM := """'"$(openssl pkey -in "$W/key" -pubout)"; echo '"""'; } > "$d/boot/pack_key.gd"
  sed -i 's#^config/custom_user_dir_name=.*#config/custom_user_dir_name="zc-e2e"#' "$d/project.godot"
  printf '{"code":%s,"name":"%s"}\n' "$2" "$1" > "$d/build_info.json"
  printf 'class_name Probe%s\nextends RefCounted\nstatic func hi() -> String: return "選單 %s"\n' "$2" "$1" > "$d/probe.gd"
  sed -i "0,/^\tUi.setup()/s//\tUi.setup()\n\tprint(\"［探測］\", Probe$2.hi(), \" \", Ui.version())/" "$d/game/menu.gd"
  [ -n "${3:-}" ] && printf '\nfunc _init() -> void: OS.kill(OS.get_process_id())\n' >> "$d/game/menu.gd"   # 壞版：選單一出現就當掉
  "$GODOT" --headless --path "$d" --import >/dev/null 2>&1
  "$GODOT" --headless --path "$d" --export-pack Android "$W/$1.pck" >"$W/$1.log" 2>&1
  [ -s "$W/$1.pck" ] || { echo "失敗 $1 匯出失敗"; tail -5 "$W/$1.log"; exit 1; }
}
make old 100 & make new 200 & make crash 300 crash & wait
for n in old new crash; do [ -s "$W/$n.pck" ] || exit 1; done
mkdir "$W/app" "$W/site"
cp "$T" "$W/app/game.x86_64"; cp "$W/old.pck" "$W/app/game.pck"
PORT="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
python3 -m http.server "$PORT" --bind 127.0.0.1 -d "$W/site" >/dev/null 2>&1 & SRV=$!
sleep 1

put() {   # 內容包 版本代碼 私鑰 [殼代數]：放上假網站
  rm -f "$W/site/"*; cp "$W/$1.pck" "$W/site/pack-$2.pck"
  bash tools/manifest.sh "$W/$1.pck" "$2" "$1" "${4:-$SHELL_N}" "$3" "$W/site/update.json"
}
boot() { OUT="$(cd "$W/app" && timeout 60 ./game.x86_64 --headless --quit-after "${FR:-400}" -- --update-base="http://127.0.0.1:${2:-$PORT}/" ${1:---auto-update} 2>&1 | grep -E "［|SCRIPT ERROR|Parse Error" | tr '\n' ' ')"; }
say() { if eval "$2"; then echo "通過 $1"; else echo "失敗 $1　（$OUT）"; FAIL=1; fi; }
is() { [[ "$OUT" == *"$1"* && "$OUT" != *ERROR* && "$OUT" != *"Parse Error"* ]]; }

boot "" 1;                    say "沒有網路：照常開內附的舊版" 'is "選單 old" && is "檢查更新失敗"'
put new 200 "$W/other"; boot; say "別把鑰匙簽的清單：不採用" 'is "選單 old" && is "清單簽章不對" && [ ! -e "$P/200" ]'
put new 200 "$W/key"; sed -i 's/200/201/' "$W/site/update.json"; boot; say "清單被改過：不採用" 'is "選單 old" && is "清單簽章不對"'
put new 200 "$W/key"; head -c 1000 /dev/urandom >> "$W/site/pack-200.pck"; boot; say "內容包和清單對不上：不收" 'is "選單 old" && is "檔案大小不對" && [ ! -e "$P/200" ]'
put new 200 "$W/key"; python3 - "$W/site/pack-200.pck" <<'PY'
import sys
b=bytearray(open(sys.argv[1],'rb').read()); b[len(b)//2]^=255; open(sys.argv[1],'wb').write(b)
PY
boot; say "內容包被換掉一個位元組：不收" 'is "選單 old" && is "檔案內容不對" && [ ! -e "$P/200" ]'
put new 200 "$W/key"; rm "$W/site/pack-200.pck"; boot; say "下載失敗：照常開舊版，不留東西" 'is "選單 old" && is "下載中斷" && ! ls "$P"/*.part >/dev/null 2>&1'
put new 200 "$W/key" $((SHELL_N+1)); FR=100 boot; say "要換殼的更新：停在提示，不下載內容包" '[[ "$OUT" != *探測* && ! -e "$P/200" ]]'
put new 200 "$W/key"; FR=100 boot " "; say "有新版：停在提示等人按，不會自己下載" '[[ "$OUT" != *探測* && ! -e "$P/200" ]]'
boot; say "按更新：下載完直接進新版（不用重新啟動），認得新版才有的類別" 'is "選單 new" && is "new・200" && is "用 200" && [ ! -e "$P/pending" ]'
boot "" 1; say "下次沒有網路：還是新版" 'is "選單 new" && is "用 200"'
put old 150 "$W/key"; boot; say "網站放舊版的清單（簽章正確）：不會降版" 'is "選單 new" && is "比看過的舊"'
put crash 300 "$W/key"; boot; boot "" 1; boot "" 1; say "新版一開就當掉：兩次之後退回上一份（不是 APK 內附的）" 'is "選單 new" && is "連續 2 次沒開到選單" && [ ! -e "$P/300" ]'
boot; say "當掉過的那一版不再下載" 'is "選單 new" && is "開不起來"'
head -c 5000 /dev/urandom > "$P/200/game.pck"; boot "" 1; say "手機上的內容包壞掉：丟掉，開內附的舊版" 'is "選單 old" && [ ! -e "$P/200" ]'
[ $FAIL = 0 ] && echo "更新實際開機 全部通過" || echo "更新實際開機 有項目失敗"
exit $FAIL
