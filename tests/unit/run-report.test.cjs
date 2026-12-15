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

// 測試跑到一半 commit 變了：這一輪作廢（2026-12-15，PR #41 的教訓）
r = run(`step a true; same_head abc1234 def5678`, false);
ok(r.rc === 1 && /^FAIL 測試中途 commit 變了（開始 abc1234，結束 def5678）/m.test(r.report) && /^合計：通過 1、失敗 1、/m.test(r.report), '開始和結束時的 commit 不一樣：記成失敗，寫明前後是哪兩個', r.report);
r = run(`step a true; same_head abc1234 abc1234; same_head "" ""`, false);
ok(r.rc === 0 && !/^FAIL /m.test(r.report), 'commit 沒變（或不在 git 倉庫裡）：不影響結果', r.report);
r = run(`same_head abc1234 ""`, false); const r2 = run(`same_head "" abc1234`, false);
ok(r.rc === 1 && /開始 abc1234，結束 沒有/.test(r.report) && r2.rc === 1 && /開始 沒有，結束 abc1234/.test(r2.report), '只有一邊讀得到 commit：也記成失敗', r.report + r2.report);
// 有還沒 commit 的修改：報告記一行「注意」，不算失敗（健康檢查 2026-12-15）
r = run(`step a true; dirty_note 3`, false);
ok(r.rc === 0 && /^注意 有 3 個檔案的修改還沒 commit/m.test(r.report) && /^合計：通過 1、失敗 0、略過 0、僅供參考 0$/m.test(r.report), '有還沒 commit 的修改：報告記一行「注意」，不算失敗、不算進合計', r.report);
r = run(`step a true; dirty_note 0; dirty_note ""; dirty_note`, false);
ok(r.rc === 0 && !/^注意 /m.test(r.report), '沒有還沒 commit 的修改（或不在 git 倉庫裡）：不記這一行', r.report);
// run.sh 真的有用到這些：效能記錄走 step_info；fast 模式「不跑瀏覽器測試」那一行是直接寫進報告，不經過 step（所以在 GitHub 上不會被算成失敗）
const RUN = path.resolve(__dirname, '../run.sh');
const sh = fs.readFileSync(RUN, 'utf8');
ok(/^HEAD0="\$\(git rev-parse --short=7 HEAD 2>\/dev\/null\)"/m.test(sh) && /^same_head "\$HEAD0" "\$\(git rev-parse --short=7 HEAD 2>\/dev\/null\)"\ntally >> "\$REPORT"$/m.test(sh) && sh.indexOf('HEAD0=') < sh.indexOf('step build '), 'run.sh：建置前記下 commit，總結前再比一次');
// 瀏覽器測試表（T-034）：組別　記錄方式　名稱　指令
const table = sh.slice(sh.indexOf("BROWSER='") + 9, sh.indexOf("\n'\n", sh.indexOf("BROWSER='"))).split('\n').filter(l => l.trim()).map(l => { const [g, kind, name, ...cmd] = l.trim().split(/\s+/); return { g, kind, name, file: cmd[0], cmd: cmd.join(' ') }; });
ok(table.length >= 13 && table.every(t => /^\d+$/.test(t.g) && /^step(_info)?$/.test(t.kind) && /^tests\/browser\/[\w-]+\.cjs$/.test(t.file)), 'run.sh：瀏覽器測試表每一行都是「組別 記錄方式 名稱 指令」', JSON.stringify(table));
const perf = table.filter(t => t.name === 'perf');
ok(perf.length === 1 && perf[0].kind === 'step_info' && table.every(t => t.name === 'perf' || t.kind === 'step'), 'run.sh：效能記錄用 step_info，其他都用 step');
ok(/^dirty_note "\$\(git status --porcelain 2>\/dev\/null \| wc -l \| tr -d ' '\)"/m.test(sh) && sh.indexOf('dirty_note "') < sh.indexOf('step build '), 'run.sh：建置前看一次有沒有還沒 commit 的修改');
ok(/^\s*echo "SKIP 瀏覽器測試（fast 模式不跑）" >> "\$REPORT"/m.test(sh), 'run.sh：fast 模式略過瀏覽器測試那一行不經過 step');
ok(new Set(table.map(t => t.name)).size === table.length && new Set(table.map(t => t.cmd)).size === table.length, 'run.sh：表裡的名稱、指令都不重複');
const files = fs.readdirSync(path.resolve(__dirname, '../browser')).filter(f => f.endsWith('.cjs')).map(f => 'tests/browser/' + f).sort();
ok(JSON.stringify([...new Set(table.map(t => t.file))].sort()) === JSON.stringify(files), 'tests/browser/ 的每一支都在 run.sh 的表裡（漏掉就沒人跑）', files.join(' '));
ok(table.some(t => t.cmd === 'tests/browser/mp.cjs') && table.some(t => t.cmd === 'tests/browser/mp.cjs relay'), '兩人連線：直連、轉送各跑一次');
// GitHub 測試設定的組別，要跟表裡的組別一模一樣（少一組，那一組的測試就沒人跑）
const yml = fs.readFileSync(path.resolve(__dirname, '../../.github/workflows/test.yml'), 'utf8');
const m = yml.match(/^\s*group: \[([\d, ]+)\]\s*$/m);
const groups = [...new Set(table.map(t => t.g))].sort();
ok(m && JSON.stringify(m[1].split(',').map(x => x.trim()).sort()) === JSON.stringify(groups), 'GitHub 測試設定的組別跟 run.sh 的表一致', (m && m[1]) + ' / ' + groups);
ok(/^\s*- run: bash tests\/run\.sh group \$\{\{ matrix\.group \}\}\s*$/m.test(yml) && /fail-fast: false/.test(yml), 'GitHub 上每一組跑 bash tests/run.sh group 組別，一組失敗不中斷其他組');
ok(!/continue-on-error/.test(yml), 'GitHub 測試設定沒有「失敗也繼續」（continue-on-error；有的話某一組失敗「總結」還是會通過）');
ok(/name: 總結\s+needs: test\s+if: always\(\)/.test(yml) && yml.includes('[ "${{ needs.test.result }}" = "success" ]'), '「總結」等所有組跑完，全部成功才通過');
// 參數寫錯要報錯，不能當成通過。ZC_ARGS_ONLY：只檢查參數就結束，不會真的跑測試
const bad = a => spawnSync('bash', [RUN, ...a], { encoding: 'utf8', env: { ...process.env, ZC_ARGS_ONLY: '1' }, timeout: 20000 }).status;
ok(bad(['group', '9']) === 2 && bad(['group']) === 2 && bad(['only']) === 2 && bad(['only', 'solo', 'nope']) === 2 && bad(['fsat']) === 2, 'run.sh：沒有的組別、沒有的名稱、打錯的模式都會報錯（結束碼 2）');
ok(bad(['group', '01']) === 2 && bad(['group', '1.0']) === 2 && bad(['only', 's.lo']) === 2 && bad(['only', '.*']) === 2, 'run.sh：組別、名稱要一字不差（01、1.0、s.lo 這種不收）');
ok(bad(['group', '1', '2']) === 2 && bad(['fast', 'solo']) === 2 && bad(['all', 'solo']) === 2 && bad(['solo']) === 2, 'run.sh：多寫的參數會報錯，不會悄悄丟掉');
ok(/\[ "\$RAN" -gt 0 \] \|\| \{ echo "FAIL [^"]*" >> "\$REPORT"; FAIL=1; \}/.test(sh) && /if want "\$g" "\$name"; then RAN=\$\(\(RAN\+1\)\); \$kind /.test(sh), 'run.sh：該跑瀏覽器測試的模式一支都沒跑到，算失敗');
ok(bad([]) === 0 && bad(['fast']) === 0 && groups.every(g => bad(['group', g]) === 0) && bad(['only', ...table.map(t => t.name)]) === 0, 'run.sh：正確的寫法（完整、fast、每一組、only 加每一個名稱）都收');
console.log(`✓ 測試報告規則：${n} 項通過`);
