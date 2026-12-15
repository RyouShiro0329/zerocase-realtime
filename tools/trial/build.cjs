// 產生試玩版（RULES 第一節第 4 條）：給主人在手機上先看的版本，放在主人專屬的 Claude 頁面，不進倉庫。
// 用法：node tools/trial/build.cjs <輸出資料夾> [試玩工具設定檔]
//   例：node tools/trial/build.cjs /tmp/trial tools/trial/time.cjs
// 做這幾件事：
//   1. 會改變遊戲內容的檔案有還沒 commit 的修改就不做（先在本機 commit）：試玩版要對得上一個 commit，收尾時用 tools/trial/same.cjs 比對。
//   2. 用 tools/build.cjs 建置到輸出資料夾（不動 dist/）。
//   3. Claude 頁面不收 .glb：把人物動作庫嵌進 index.html，再刪掉那個檔（倉庫裡的程式不這樣做）。
//   4. 有給設定檔時加上「試玩工具」：一顆預設收起的按鈕，點開才出現設定檔裡的按鈕與一行狀態。
// 試玩工具一定放在 #root 裡面：主人直拿手機時，遊戲畫面（#root）會整個轉 90 度；
//   放在 #root 外面（例如 position:fixed 貼著 body）按鈕就不會跟著轉，還會蓋住搖桿（2026-12-14 主人指出）。
//   位置在左上角任務文字下面，不蓋住左搖桿與右邊的圓形按鈕。
// 發布前要用直拿手機的畫面（390×844、觸控）截圖，親眼確認按鈕方向跟遊戲一致、按得到。
// 設定檔（.cjs）：module.exports = { info: '回傳一行狀態文字的 JS 運算式（可省略）', buttons: [{ label: '按鈕上的字', run: '按下時執行的 JS' }] }；兩者都用得到 G（window.__G）
//   pre：在遊戲程式之前執行的 JS（可省略；例如帳號的假後端，T-033）
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const MARK = '.zc-trial', ROOT = path.resolve(__dirname, '../..'), OUT = process.argv[2] && path.resolve(process.argv[2]), CFG = process.argv[3] && require(path.resolve(process.argv[3]));
if (!OUT) { console.error('用法：node tools/trial/build.cjs <輸出資料夾> [試玩工具設定檔]'); process.exit(1); }
// 建置會先把輸出資料夾整個刪掉：只准用倉庫外面的資料夾，而且只准是空的、還不存在的、或上一次的試玩版（裡面有這支工具留下的記號檔 .zc-trial）
// 比路徑前先把符號連結解開（資料夾還不存在時，解開它已經存在的那一段上層）
const real = p => { let cur = p; const rest = []; while (!fs.existsSync(cur)) { const up = path.dirname(cur); if (up === cur) break; rest.unshift(path.basename(cur)); cur = up; } return path.join(fs.realpathSync(cur), ...rest); };
const RR = real(ROOT), RO = real(OUT), inRepo = !path.relative(RR, RO).startsWith('..') || !path.relative(RO, RR).startsWith('..');
if (inRepo) { console.error('輸出資料夾要在倉庫外面（建置會先把它整個刪掉）：' + OUT); process.exit(1); }
if (fs.existsSync(OUT) && (!fs.statSync(OUT).isDirectory() || (fs.readdirSync(OUT).length && !fs.existsSync(path.join(OUT, MARK))))) { console.error('輸出資料夾已經有別的東西，不是上一次的試玩版，不刪：' + OUT); process.exit(1); }
// 試玩版要對得上一個 commit（RULES 第一節第 4 條）：會改變遊戲內容的檔案（範圍見 same.cjs 的 GAME）有還沒 commit 的修改就不做，先 commit。
// 這樣試玩版畫面上的 7 碼就是它的內容，收尾時（RULES 第六節第 1 步）才能用 tools/trial/same.cjs 比對主人看過的那一版之後有沒有再動到遊戲。
const { dirty } = require('./same.cjs'), DIRTY = dirty(ROOT);
if (DIRTY.length) { console.error(`遊戲檔案有 ${DIRTY.length} 個還沒 commit 的修改，先 commit 再做試玩版：\n  ` + DIRTY.join('\n  ')); process.exit(1); }
const HEAD = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
execFileSync('node', [path.join(ROOT, 'tools/build.cjs')], { env: { ...process.env, ZC_DIST: OUT }, stdio: 'inherit' });
const file = path.join(OUT, 'index.html'); let s = fs.readFileSync(file, 'utf8');
const once = (re, what) => { const m = s.match(new RegExp(re.source, 'g')); if (!m || m.length !== 1) { console.error(`試玩版：找不到（或不只一處）${what}，tools/trial/build.cjs 要跟著改`); process.exit(1); } };

// 動作庫嵌進網頁：打包後的程式是「new 載入器().loadAsync(變數)」，改成直接解析嵌進來的資料
const GLB = 'assets/models/quaternius-ual-anims.glb', nameRe = /(\w+)="assets\/models\/quaternius-ual-anims\.glb"/;
once(nameRe, '動作庫的檔名'); const v = s.match(nameRe)[1], loadRe = new RegExp('(new \\w+(?:\\(\\))?)\\.loadAsync\\(' + v + '\\)');
once(loadRe, '載入動作庫的那一行');
s = s.replace(loadRe, (m, a) => a + '.parseAsync(window.__ANIMBUF(),"")');
const b64 = fs.readFileSync(path.join(OUT, GLB)).toString('base64');
once(/<\/head>/, '</head>');
s = s.replace('</head>', () => `<script>window.__ANIMBUF=function(){var b=atob("${b64}"),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer;};</script></head>`);
fs.rmSync(path.join(OUT, GLB)); fs.rmSync(path.join(OUT, '.nojekyll'), { force: true });

// 試玩工具
if (CFG && CFG.pre) s = s.replace('</head>', () => `<script>${CFG.pre.replace(/<\/script/g, '<\\/script')}</script></head>`);
if (CFG) {
  const btn = 'padding:6px 8px;background:#222;color:#eee;border:1px solid #777;border-radius:3px;font:12px sans-serif';
  const html = `<button data-i="tog" style="${btn}">試玩工具 ▸</button><span id="trialI" style="display:none;color:#ffd76a;text-shadow:0 0 3px #000;max-width:200px"></span>`
    + `<div id="trialB" style="display:none;grid-template-columns:auto auto;gap:4px">${CFG.buttons.map((b, i) => `<button data-i="${i}" style="${btn}">${b.label}</button>`).join('')}</div>`;
  const js = `(function(){var r=document.getElementById('root'),b=document.createElement('div');b.id='trialT';
b.style.cssText='position:absolute;left:12px;top:150px;z-index:30;display:flex;flex-direction:column;align-items:flex-start;gap:4px;font:12px sans-serif;opacity:.9';
b.innerHTML=${JSON.stringify(html)};r.appendChild(b);
var RUN=[${CFG.buttons.map(b => `function(G){${b.run}}`).join(',')}],INFO=${CFG.info ? `function(G){return ${CFG.info}}` : 'null'},I=document.getElementById('trialI'),B=document.getElementById('trialB');
['pointerdown','pointerup','touchstart','mousedown'].forEach(function(ev){b.addEventListener(ev,function(e){e.stopPropagation();});});
b.addEventListener('click',function(e){e.stopPropagation();var k=e.target.dataset&&e.target.dataset.i;if(k==null)return;
if(k==='tog'){var o=B.style.display==='none';B.style.display=o?'grid':'none';I.style.display=o&&INFO?'':'none';e.target.textContent=o?'試玩工具 ▾':'試玩工具 ▸';return;}
if(window.__G)RUN[+k](window.__G);});
if(INFO)setInterval(function(){if(window.__G)I.textContent=INFO(window.__G);},500);})();`;
  once(/<\/body>/, '</body>');
  s = s.replace('</body>', () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script></body>`);
}
fs.writeFileSync(file, s); fs.writeFileSync(path.join(OUT, MARK), '這個資料夾是 tools/trial/build.cjs 產生的試玩版，下次產生時會整個刪掉重做。\n');
console.log(`試玩版：${file}（${s.length / 1024 | 0} KB）${CFG ? `，試玩工具 ${CFG.buttons.length} 顆` : '，沒有試玩工具'}。發布前用直拿手機的畫面截圖確認。\n試玩版對應的 commit：${HEAD}（回報主人時寫上；收尾時跑 node tools/trial/same.cjs ${HEAD}）`);
