// 試玩版對得上 commit（RULES 第一節第 8 條，健康檢查 2026-12-15）：tools/trial/same.cjs 的 dirty、changed，
// 以及 tools/trial/build.cjs 真的在建置前擋下還沒 commit 的遊戲修改。用暫存資料夾裡的小倉庫測，不動這個倉庫。
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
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
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
ok(['src', 'tpl.html', 'data', 'assets', 'docs/CREDITS.md'].every(p => GAME.includes(p)), '遊戲檔案的範圍包含建置會讀的每一處（src、tpl.html、data、assets、製作與授權）');
const b = fs.readFileSync(path.resolve(__dirname, '../../tools/trial/build.cjs'), 'utf8');
ok(/if \(DIRTY\.length\) \{ console\.error\([^\n]*process\.exit\(1\); \}/.test(b) && b.indexOf('DIRTY = dirty(ROOT)') > 0 && b.indexOf('if (DIRTY.length)') < b.indexOf("'tools/build.cjs')]"), '試玩版工具：遊戲檔案有還沒 commit 的修改就不建置');
console.log(`✓ 試玩版對得上 commit：${n} 項通過`);
