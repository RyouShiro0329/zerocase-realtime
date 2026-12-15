#!/usr/bin/env bash
# 用法：
#   bash tests/run.sh fast            建置＋單元測試（約 10 秒）
#   bash tests/run.sh only 名稱…      再加上指定的幾支瀏覽器測試（名稱是下面那張表的第三欄，例如 only solo mp-relay）；
#                                     本機開 PR 前用這個，沒跑的那幾支在報告裡記 SKIP（docs/RULES.md 第五節）
#   bash tests/run.sh group 組別      再加上那一組的瀏覽器測試；GitHub 上分組同時跑（.github/workflows/test.yml）
#   bash tests/run.sh                 完整：全部瀏覽器測試一支接一支跑（GitHub 測試機上約 20 分鐘）
# 結果寫在 test-results/report.txt；任何一項失敗，結束碼就不是 0
# 在 GitHub 上（CI=true）被略過的項目算失敗；效能記錄標 INFO，不算通過也不算失敗
cd "$(dirname "$0")/.." || exit 1

# 瀏覽器測試表：組別　記錄方式　名稱　指令（報告裡的名稱是「browser-名稱」）。
# 新增瀏覽器測試時在這裡加一行，放進目前最快跑完的那一組；tests/unit/run-report.test.cjs 會檢查
# tests/browser/ 的每一支都在表裡、表裡的組別跟 GitHub 測試設定的組別一致（漏掉就等於沒人跑）。
# 分組依據（2026-12-15 GitHub 測試機的秒數）：第 1 組 417、第 2 組 434、第 3 組 388。
BROWSER='
1 step      solo       tests/browser/solo.cjs
2 step      pc         tests/browser/pc.cjs
2 step      hotel      tests/browser/hotel.cjs
2 step      rot-touch  tests/browser/rot-touch.cjs
3 step      mp-direct  tests/browser/mp.cjs
3 step      mp-relay   tests/browser/mp.cjs relay
3 step      mp-4p      tests/browser/mp-4p.cjs
3 step      body       tests/browser/body.cjs
3 step      fatigue    tests/browser/fatigue.cjs
3 step      rest       tests/browser/rest.cjs
3 step      save       tests/browser/save.cjs
3 step      acct       tests/browser/acct.cjs
3 step      food       tests/browser/food.cjs
2 step_info perf       tests/browser/perf.cjs
'
# perf 只記錄畫面張數，報告標 INFO（僅供參考）

MODE="${1:-all}"; shift
names() { echo "$BROWSER" | awk 'NF{print $3}'; }
case "$MODE" in
  all|fast) [ $# -eq 0 ] || { echo "「$MODE」後面不能再寫東西（多了：$*）。只跑幾支用 only 名稱…"; exit 2; } ;;
  group) GROUP="$1"; [ $# -le 1 ] || { echo "group 後面只能寫一個組別（多了：${*:2}）"; exit 2; }
    echo "$BROWSER" | awk 'NF{print $1}' | grep -qxF -- "$GROUP" || { echo "沒有這一組：「$GROUP」（有的組別：$(echo "$BROWSER" | awk 'NF{print $1}' | sort -u | xargs)）"; exit 2; } ;;
  only) ONLY=" $* "; [ $# -gt 0 ] || { echo "only 後面要寫名稱：$(names | xargs)"; exit 2; }
    for n in "$@"; do names | grep -qxF -- "$n" || { echo "沒有這一支：「$n」（有的名稱：$(names | xargs)）"; exit 2; }; done ;;
  *) echo "看不懂「$MODE」。用法見 tests/run.sh 開頭"; exit 2 ;;
esac
[ -n "$ZC_ARGS_ONLY" ] && { echo "參數沒問題（ZC_ARGS_ONLY：只檢查參數，沒有跑測試）"; exit 0; }   # 只檢查參數、不跑測試（tests/unit/run-report.test.cjs 用；它自己就是被這支腳本叫起來的，不能再往下跑）
want() {   # $1 組別、$2 名稱：這次要不要跑
  case "$MODE" in
    all) return 0 ;;
    group) [ "$1" = "$GROUP" ] ;;
    only) case "$ONLY" in *" $2 "*) return 0 ;; esac; return 1 ;;
    *) return 1 ;;
  esac
}

mkdir -p test-results
REPORT=test-results/report.txt; : > "$REPORT"
FAIL=0
. tests/helpers/step.sh   # step、step_info、same_head、tally
HEAD0="$(git rev-parse --short=7 HEAD 2>/dev/null)"   # 結束時再看一次，中途變了這一輪作廢
step build node tools/build.cjs
for t in tests/unit/*.test.cjs; do step "unit-$(basename "$t" .test.cjs)" node "$t"; done
if [ "$MODE" = fast ]; then
  echo "SKIP 瀏覽器測試（fast 模式不跑）" >> "$REPORT"
else
  RAN=0
  while read -r g kind name cmd <&3; do
    [ -n "$g" ] || continue
    if want "$g" "$name"; then RAN=$((RAN+1)); $kind "browser-$name" node $cmd
    elif [ "$MODE" = only ]; then echo "SKIP browser-$name（這次沒跑：只跑指定的幾支）" >> "$REPORT"; fi
  done 3<<< "$BROWSER"
  # 這幾種模式一定要跑到瀏覽器測試；一支都沒跑到就是腳本壞了，不能當成通過
  [ "$RAN" -gt 0 ] || { echo "FAIL 瀏覽器測試一支都沒跑到（模式：$MODE）" >> "$REPORT"; FAIL=1; }
  [ "$MODE" = group ] && echo "（這是第 $GROUP 組；其他組的瀏覽器測試在別台測試機同時跑，各有各的報告）" >> "$REPORT"
fi
same_head "$HEAD0" "$(git rev-parse --short=7 HEAD 2>/dev/null)"
tally >> "$REPORT"
echo; echo "== 總結"; cat "$REPORT"
exit $FAIL
