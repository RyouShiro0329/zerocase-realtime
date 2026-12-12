// tests/run.sh 的記錄規則（tests/helpers/step.sh）：
// 健康檢查 R1（2026-12-12 做）：在 GitHub 上（CI=true）被略過的項目要算失敗，不能綠燈放行。
// 健康檢查 R2（2026-12-12 做）：只記錄數字的項目（效能記錄）標 INFO，不跟 PASS 混在一起。
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const STEP = path.resolve(__dirname, '../helpers/step.sh');
let n = 0; const ok = (c, m, extra) => { assert(c, m + (extra ? '\n' + extra : '')); n++; console.log('  ✓ ' + m); };

// 在暫存資料夾裡跑一段：先載入 step.sh，再執行 body；回傳報告內容與結束碼（＝FAIL）
function run(body, ci) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zc-step-')); fs.mkdirSync(path.join(dir, 'test-results'));
  const env = { ...process.env }; delete env.CI; if (ci) env.CI = 'true';
  const r = spawnSync('bash', ['-c', `REPORT=test-results/report.txt; : > "$REPORT"; FAIL=0; . "${STEP}"; ${body}; tally >> "$REPORT"; exit $FAIL`], { cwd: dir, env, encoding: 'utf8' });
  const report = fs.readFileSync(path.join(dir, 'test-results/report.txt'), 'utf8'); fs.rmSync(dir, { recursive: true, force: true });
  return { rc: r.status, report };
}
const SKIPPER = `step a bash -c 'echo "SKIP 瀏覽器：開不起來"'`;

let r = run(SKIPPER, false);
ok(r.rc === 0 && /^SKIP a（開不起來）$/m.test(r.report), '本機：印了 SKIP 的項目記成略過，不算失敗', r.report);
r = run(SKIPPER, true);
ok(r.rc === 1 && /^FAIL a（在 GitHub 上被略過：開不起來）$/m.test(r.report) && !/^SKIP /m.test(r.report), 'GitHub 上（CI=true）：印了 SKIP 的項目算失敗', r.report);
r = run(`step a true; step b false`, true);
ok(r.rc === 1 && /^PASS a$/m.test(r.report) && /^FAIL b$/m.test(r.report), '結束碼 0 記通過、不是 0 記失敗（GitHub 上也一樣）', r.report);
r = run(`step_info p true`, true);
ok(r.rc === 0 && /^INFO p（僅供參考/m.test(r.report) && !/^PASS /m.test(r.report), '只記錄數字的項目標 INFO，不記成通過', r.report);
r = run(SKIPPER.replace('step a', 'step_info a'), true);
ok(r.rc === 1 && /^FAIL a（在 GitHub 上被略過：開不起來）$/m.test(r.report), '只記錄數字的項目在 GitHub 上被略過，一樣算失敗', r.report);
r = run(`step a bash -c 'echo "  這一行中間有 SKIP 字樣"'`, true);
ok(r.rc === 0 && /^PASS a$/m.test(r.report), '只有整行開頭的 SKIP 才算略過（輸出中間出現 SKIP 不算）', r.report);
r = run(`step_info p false`, false);
ok(r.rc === 1 && /^FAIL p$/m.test(r.report), '只記錄數字的項目，程式壞掉一樣算失敗', r.report);
r = run(`step a true; step b false; ${SKIPPER.replace('step a', 'step c')}; step_info p true`, false);
ok(/^合計：通過 1、失敗 1、略過 1、僅供參考 1$/m.test(r.report), '總結最後一行分開列出通過、失敗、略過、僅供參考各幾項', r.report);

// run.sh 真的有用到這些：效能記錄走 step_info；fast 模式「不跑瀏覽器測試」那一行是直接寫進報告，不經過 step（所以在 GitHub 上不會被算成失敗）
const sh = fs.readFileSync(path.resolve(__dirname, '../run.sh'), 'utf8');
ok(/^\s*step_info browser-perf /m.test(sh) && !/^\s*step browser-perf /m.test(sh), 'run.sh：效能記錄用 step_info');
ok(/^\s*echo "SKIP 瀏覽器測試（fast 模式不跑）" >> "\$REPORT"/m.test(sh), 'run.sh：fast 模式略過瀏覽器測試那一行不經過 step');
console.log(`✓ 測試報告規則：${n} 項通過`);
