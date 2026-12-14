// 建置：src/ + tpl.html + data/ + assets/ → dist/（發布成品，不進倉庫）
// 用法：node tools/build.cjs
//       ZC_FLOORS=<地圖檔> ZC_DIST=<輸出資料夾> node tools/build.cjs  （試玩版：換一份地圖、輸出到別處，不動 dist/）
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'); process.chdir(ROOT);
const DIST = path.resolve(process.env.ZC_DIST || 'dist'), FLOORS_FILE = process.env.ZC_FLOORS || 'data/floors.json';
fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST, { recursive: true });
// 版本編號：「v版本・Build 號・commit 前 7 碼」（主人 2026-12-15，照文字版）。版本與 Build 來自 src/version.json（升版用 node tools/release.cjs），
// commit 前 7 碼留著給合併後核對正式站（tools/check-deployed.sh）。顯示在開頭第一頁右下角、第二頁標題列、遊戲中左下角、背包標題列
const commit = execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim();
const ver = JSON.parse(fs.readFileSync('src/version.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(ver.v) || !Number.isSafeInteger(ver.b) || ver.b <= 0 || Object.keys(ver).sort().join() !== 'b,t,v') throw new Error('src/version.json 格式錯誤（要有 v、b、t 三欄）');
const VER = `v${ver.v}・Build ${ver.b}・${commit}`;
const floors = fs.readFileSync(FLOORS_FILE, 'utf8'), face = fs.readFileSync('data/face.json', 'utf8');
execSync(`"${path.join(ROOT, 'node_modules/.bin/esbuild')}" src/main.js --bundle --minify --format=iife --target=es2020 --outfile="${path.join(DIST, 'bundle.js')}" --log-level=warning`, { stdio: 'inherit' });
const b = fs.readFileSync(path.join(DIST, 'bundle.js'), 'utf8').replace(/<\/script/g, '<\\/script'); fs.rmSync(path.join(DIST, 'bundle.js'));
// 「製作與授權」頁（設定裡，照文字版）：內容直接取自 docs/CREDITS.md，不另外維護一份
const escH = s => s.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
const credits = fs.readFileSync('docs/CREDITS.md', 'utf8').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const h = l.match(/^#+\s*(.*)$/); const x = escH((h ? h[1] : l.replace(/^-\s*/, '')).replace(/[`*]/g, '').replace(/<(https?:[^>]+)>/g, '$1')); return h ? `<h4>${x}</h4>` : `<p>${x}</p>`; }).join('');
const t = fs.readFileSync('tpl.html', 'utf8').replace('/*CREDITS*/', () => credits).replace('/*FLOOR*/null', () => floors).replace('/*FACE*/""', () => face).replace('/*BUNDLE*/', () => b).replaceAll('/*VER*/', () => VER);   // 版本編號的位置見上面
fs.writeFileSync(path.join(DIST, 'index.html'), t);
fs.cpSync('assets', path.join(DIST, 'assets'), { recursive: true });
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
console.log(`建置完成（版本 ${VER}）：dist/index.html ${(t.length / 1024 | 0)} KB（程式 ${(b.length / 1024 | 0)} KB）`);
