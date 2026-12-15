# tests/run.sh 用的記錄函式（另外放一個檔，tests/unit/run-report.test.cjs 才測得到）。
# 用之前要先設好 REPORT（報告檔）和 FAIL=0；每一步的輸出寫在 test-results/<名稱>.log。
#   step 名稱 指令…       結束碼 0 記 PASS，不是 0 記 FAIL。
#                         結束碼 0 但印了「SKIP 」開頭的行：本機記 SKIP；GitHub 上（CI=true）記 FAIL，
#                         因為那裡每一項都應該真的跑到，被略過就等於沒測（健康檢查 R1，2026-12-12 做）。
#                         只認整行開頭的「SKIP 」；測試裡個別檢查自己印的「未測試：…」不在這裡管。
#   step_info 名稱 指令…  只記錄數字、不判定好壞的項目：結束碼 0 記 INFO（僅供參考），不跟 PASS 混在一起；
#                         不是 0（程式壞掉）一樣記 FAIL；印了 SKIP 的處理跟 step 一樣（健康檢查 R2）。
step() {
  local name="$1"; shift; echo "== $name"; "$@" > "test-results/$name.log" 2>&1; local rc=$?; cat "test-results/$name.log"
  if [ $rc = 0 ] && grep -q "^SKIP " "test-results/$name.log"; then
    local why; why="$(grep -m1 "^SKIP " "test-results/$name.log" | sed "s/^SKIP [^：]*：//")"
    if [ "$CI" = "true" ]; then echo "FAIL $name（在 GitHub 上被略過：$why）" >> "$REPORT"; FAIL=1
    else echo "SKIP $name（$why）" >> "$REPORT"; fi
  elif [ $rc = 0 ]; then echo "PASS $name" >> "$REPORT"
  else echo "FAIL $name" >> "$REPORT"; FAIL=1; fi
}
step_info() {
  local name="$1"; shift; echo "== $name"; "$@" > "test-results/$name.log" 2>&1; local rc=$?; cat "test-results/$name.log"
  if [ $rc = 0 ] && grep -q "^SKIP " "test-results/$name.log"; then
    local why; why="$(grep -m1 "^SKIP " "test-results/$name.log" | sed "s/^SKIP [^：]*：//")"
    if [ "$CI" = "true" ]; then echo "FAIL $name（在 GitHub 上被略過：$why）" >> "$REPORT"; FAIL=1
    else echo "SKIP $name（$why）" >> "$REPORT"; fi
  elif [ $rc = 0 ]; then echo "INFO $name（僅供參考，只記錄數字、不判定）" >> "$REPORT"
  else echo "FAIL $name" >> "$REPORT"; FAIL=1; fi
}
# same_head 開始時的commit 結束時的commit：兩個不一樣（測試跑到一半有人 commit）就記 FAIL，這一輪作廢。
#   成品裡的版本號最後 7 碼是建置當下的 commit，中途 commit 會讓「版本號＝目前 commit」那類檢查對不上，
#   其他結果測到的也不是最後那一份（2026-12-15 PR #41 的教訓）。兩個都是空的（不在 git 倉庫裡）不算。
same_head() {
  [ "$1" = "$2" ] && return 0
  echo "FAIL 測試中途 commit 變了（開始 ${1:-沒有}，結束 ${2:-沒有}）：這一輪作廢，commit 完再重跑" >> "$REPORT"; FAIL=1
}
# dirty_note 幾個檔案：有還沒 commit 的修改（數字大於 0）就在報告記一行「注意」。不算失敗（開發中本來就會這樣跑），
#   但這一輪測的是資料夾裡的內容、不是 commit 裡的：漏 commit 一個檔案時本機會通過，推上去 GitHub 才失敗（健康檢查 2026-12-15）。
#   開 PR 前的那一輪報告裡不該有這一行。
dirty_note() {
  [ "${1:-0}" -gt 0 ] 2>/dev/null || return 0
  echo "注意 有 $1 個檔案的修改還沒 commit：這一輪測的是資料夾裡的內容，不是 commit 裡的。開 PR 前的那一輪要先 commit 再跑" >> "$REPORT"
}
# 總結最後一行：各種結果各有幾項
tally() { echo "合計：通過 $(grep -c '^PASS ' "$REPORT")、失敗 $(grep -c '^FAIL ' "$REPORT")、略過 $(grep -c '^SKIP ' "$REPORT")、僅供參考 $(grep -c '^INFO ' "$REPORT")"; }
