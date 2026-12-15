#!/usr/bin/env bash
# 用法：bash tests/run.sh [fast]
#   fast：建置＋單元測試（約 10 秒）
#   不加：再加上瀏覽器測試（單人、電腦操作、旅館、假橫向觸控、兩人直連、兩人轉送、四人、人物模型、時間與疲勞、休息與營火、存檔與讀檔、帳號、效能記錄；約 5～8 分鐘）
# 結果寫在 test-results/report.txt；任何一項失敗，結束碼就不是 0
# 在 GitHub 上（CI=true）被略過的項目算失敗；效能記錄標 INFO，不算通過也不算失敗
cd "$(dirname "$0")/.." || exit 1
mkdir -p test-results
REPORT=test-results/report.txt; : > "$REPORT"
FAIL=0
. tests/helpers/step.sh   # step、step_info、tally
step build node tools/build.cjs
for t in tests/unit/*.test.cjs; do step "unit-$(basename "$t" .test.cjs)" node "$t"; done
if [ "$1" != "fast" ]; then
  step browser-solo node tests/browser/solo.cjs
  step browser-pc node tests/browser/pc.cjs
  step browser-hotel node tests/browser/hotel.cjs
  step browser-rot-touch node tests/browser/rot-touch.cjs
  step browser-mp-direct node tests/browser/mp.cjs
  step browser-mp-relay node tests/browser/mp.cjs relay
  step browser-mp-4p node tests/browser/mp-4p.cjs
  step browser-body node tests/browser/body.cjs
  step browser-fatigue node tests/browser/fatigue.cjs
  step browser-rest node tests/browser/rest.cjs
  step browser-save node tests/browser/save.cjs
  step browser-acct node tests/browser/acct.cjs
  step_info browser-perf node tests/browser/perf.cjs   # 只記錄畫面張數，報告標 INFO（僅供參考）
else
  echo "SKIP 瀏覽器測試（fast 模式不跑）" >> "$REPORT"
fi
tally >> "$REPORT"
echo; echo "== 總結"; cat "$REPORT"
exit $FAIL
