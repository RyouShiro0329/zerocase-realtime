// 試玩版和現在的遊戲檔案差在哪（RULES 第一節第 8 條）：主人看過的是某個 commit 做的試玩版，推之前確認之後沒有再動到遊戲。
// 用法：node tools/trial/same.cjs <主人看過的試玩版是哪個 commit>
//   沒有差異：結束碼 0。有差異：列出檔案，結束碼 1（那些修改主人還沒看過，要再給一次試玩版）。
// 只看會改變遊戲內容的檔案（GAME）：原始碼與素材、製作與授權頁、建置工具、旅館地圖的正本、套件版本（three.js 會打包進遊戲）；版本號 src/version.json 不算（升版是主人說可以推之後才做的）。
// 還沒 commit 的修改、還沒加進 git 的新檔案也算。tools/trial/build.cjs 也用這裡的 dirty()：遊戲檔案有沒 commit 的修改時不做試玩版。
const { execFileSync } = require('child_process'), path = require('path');
const GAME = ['src', 'tpl.html', 'data', 'assets', 'docs/CREDITS.md', 'tools/build.cjs', 'tools/hotel', 'package.json', 'package-lock.json'], SKIP = ['src/version.json'];
const git = (root, a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n').filter(Boolean);
// 遊戲檔案裡還沒 commit 的修改（含還沒加進 git 的新檔案）
const dirty = root => git(root, ['status', '--porcelain', '--', ...GAME]).map(l => l.slice(3));
// 從 base 那個 commit 到現在資料夾裡的內容，哪些遊戲檔案不一樣
const changed = (root, base) => [...new Set([...git(root, ['diff', '--name-only', base, '--', ...GAME]), ...git(root, ['ls-files', '--others', '--exclude-standard', '--', ...GAME])])].filter(f => !SKIP.includes(f)).sort();
module.exports = { GAME, dirty, changed };
if (require.main === module) {
  const ROOT = path.resolve(__dirname, '../..'), base = process.argv[2];
  if (!base) { console.error('用法：node tools/trial/same.cjs <主人看過的試玩版是哪個 commit>'); process.exit(2); }
  let list; try { list = changed(ROOT, base); } catch (e) { console.error('git 比對失敗（多半是找不到這個 commit）：' + base); process.exit(2); }
  if (!list.length) { console.log(`跟試玩版（${base}）比，遊戲檔案沒有差異（版本號不算）。`); process.exit(0); }
  console.error(`跟試玩版（${base}）比，這 ${list.length} 個遊戲檔案不一樣，主人還沒看過：\n  ` + list.join('\n  ')); process.exit(1);
}
