// 試玩版對得上 commit（RULES 第一節第 8 條，健康檢查 2026-12-15）：tools/trial/same.cjs 的 dirty、changed，
// 以及 tools/trial/build.cjs 真的在建置前擋下還沒 commit 的遊戲修改。用暫存資料夾裡的小倉庫測，不動這個倉庫。
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const { GAME, dirty, changed } = require('../../tools/trial/same.cjs');
let n = 0; const ok = (c, m, extra) => { assert(c, m + (extra ? '\n' + extra : '')); n++; console.log('  ✓ ' + m); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zc-same-'));
const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' }).trim();
const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
try {
  git('init', '-q'); put('src/a.js', '1'); put('src/version.json', '{}'); put('tpl.html', 'x'); put('docs/RULES.md', 'r'); put('tests/t.cjs', 't');
  git('add', '-A'); git('commit', '-qm', 'base'); const base = git('rev-parse', 'HEAD');
  ok(dirty(dir).length === 0 && changed(dir, base).length === 0, '剛 commit 完：沒有還沒 commit 的修改，跟自己比沒有差異');
  put('docs/RULES.md', 'r2'); put('tests/t.cjs', 't2'); put('tools/x.cjs', 'x');
  ok(dirty(dir).length === 0 && changed(dir, base).length === 0, '只動文件、測試、工具：不算遊戲檔案', dirty(dir).join());
  put('src/a.js', '2');
  ok(dirty(dir).join() === 'src/a.js' && changed(dir, base).join() === 'src/a.js', '改了遊戲檔案還沒 commit：兩邊都抓得到');
  git('add', '-A'); git('commit', '-qm', 'game');
  ok(dirty(dir).length === 0 && changed(dir, base).join() === 'src/a.js', 'commit 之後：資料夾是乾淨的，但跟試玩版那個 commit 比還是不一樣');
  put('src/a.js', '1'); git('commit', '-qam', 'back'); put('src/version.json', '{"v":1}'); git('commit', '-qam', 'ver');
  ok(changed(dir, base).length === 0, '只有版本號不一樣：不算（升版是主人說可以推之後才做的）', changed(dir, base).join());
  put('assets/new.png', 'p'); put('data/new.json', '{}');
  ok(dirty(dir).sort().join() === 'assets/,data/' && changed(dir, base).join() === 'assets/new.png,data/new.json', '還沒加進 git 的新檔案也算', dirty(dir).join() + ' / ' + changed(dir, base).join());
  git('add', '-A'); git('commit', '-qm', 'new'); let base2 = git('rev-parse', 'HEAD');
  for (const f of ['tools/build.cjs', 'tools/hotel/spec.cjs', 'package.json', 'package-lock.json']) {
    put(f, f.endsWith('.json') ? '{"name":"changed"}' : '// changed');
    ok(dirty(dir).length === 1 && changed(dir, base2).join() === f, `改了 ${f} 也算（會改變遊戲內容）`, dirty(dir).join() + ' / ' + changed(dir, base2).join());
    git('add', '-A'); git('commit', '-qm', f); base2 = git('rev-parse', 'HEAD');
  }
  // 實際執行兩支工具（審查 2026-12-15：原本只測函式，指令的結束碼和試玩版工具擋不擋沒有測到）。
  // 把工具複製進小倉庫再執行：它們用自己所在的位置找倉庫。tools/build.cjs 換成一支只留記號的假建置。
  const TOOLS = path.resolve(__dirname, '../../tools/trial'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'zc-same-out-'));
  put('tools/trial/same.cjs', fs.readFileSync(path.join(TOOLS, 'same.cjs'), 'utf8')); put('tools/trial/build.cjs', fs.readFileSync(path.join(TOOLS, 'build.cjs'), 'utf8'));
  put('tools/build.cjs', "require('fs').writeFileSync(require('path').join(process.env.ZC_DIST, 'BUILT'), '1');");
  git('add', '-A'); git('commit', '-qm', 'tools'); const base3 = git('rev-parse', 'HEAD');
  const cli = (...a) => spawnSync('node', [path.join(dir, 'tools/trial/same.cjs'), ...a], { encoding: 'utf8' });
  const trial = () => spawnSync('node', [path.join(dir, 'tools/trial/build.cjs'), out], { encoding: 'utf8' });
  let r = cli(base3);
  ok(r.status === 0 && /沒有差異/.test(r.stdout), 'same.cjs：沒有差異時結束碼 0', r.stdout + r.stderr);
  r = trial();
  ok(fs.existsSync(path.join(out, 'BUILT')) && !/還沒 commit/.test(r.stderr), '試玩版工具：沒有還沒 commit 的修改時會往下建置', r.stdout + r.stderr);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
  put('src/a.js', '3');
  r = cli(base3);
  ok(r.status === 1 && /src\/a\.js/.test(r.stderr), 'same.cjs：遊戲檔案有差異時結束碼 1，並列出檔案', r.stdout + r.stderr);
  r = trial();
  ok(r.status === 1 && /還沒 commit/.test(r.stderr) && /src\/a\.js/.test(r.stderr) && !fs.existsSync(path.join(out, 'BUILT')), '試玩版工具：實際執行，有還沒 commit 的遊戲修改時不建置、結束碼 1，並列出檔案', r.stdout + r.stderr);
  r = cli('0000000000000000000000000000000000000000'); const r0 = cli();
  ok(r.status === 2 && r0.status === 2, 'same.cjs：找不到那個 commit、沒寫 commit 都是結束碼 2（不能當成沒有差異）', r.stdout + r.stderr);
  fs.rmSync(out, { recursive: true, force: true });
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
ok(['src', 'tpl.html', 'data', 'assets', 'docs/CREDITS.md', 'tools/build.cjs', 'tools/hotel', 'package.json', 'package-lock.json'].every(p => GAME.includes(p)), '範圍包含會改變遊戲內容的每一處（原始碼與素材、製作與授權、建置工具、旅館地圖正本、套件版本）');
const b = fs.readFileSync(path.resolve(__dirname, '../../tools/trial/build.cjs'), 'utf8');
ok(/if \(DIRTY\.length\) \{ console\.error\([^\n]*process\.exit\(1\); \}/.test(b) && b.indexOf('DIRTY = dirty(ROOT)') > 0 && b.indexOf('if (DIRTY.length)') < b.indexOf("'tools/build.cjs')]"), '試玩版工具：遊戲檔案有還沒 commit 的修改就不建置');
console.log(`✓ 試玩版對得上 commit：${n} 項通過`);
