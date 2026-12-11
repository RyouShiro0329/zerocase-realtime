// 建置：src/ + tpl.html + data/ + assets/ → dist/（發布成品，不進倉庫）
// 用法：node tools/build.cjs
//       ZC_FLOORS=<地圖檔> ZC_DIST=<輸出資料夾> node tools/build.cjs  （試玩版：換一份地圖、輸出到別處，不動 dist/）
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'); process.chdir(ROOT);
const DIST = path.resolve(process.env.ZC_DIST || 'dist'), FLOORS_FILE = process.env.ZC_FLOORS || 'data/floors.json';
fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST, { recursive: true });
// 版本編號：commit 前 7 碼＋建置時間（台北），顯示在開頭兩頁、遊戲中左下角、背包標題列，合併後打開網站核對用
const commit = execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim();
const when = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const VER = `${commit}・${when}`;
const floors = fs.readFileSync(FLOORS_FILE, 'utf8'), face = fs.readFileSync('data/face.json', 'utf8');
execSync(`"${path.join(ROOT, 'node_modules/.bin/esbuild')}" src/main.js --bundle --minify --format=iife --target=es2020 --outfile="${path.join(DIST, 'bundle.js')}" --log-level=warning`, { stdio: 'inherit' });
const b = fs.readFileSync(path.join(DIST, 'bundle.js'), 'utf8').replace(/<\/script/g, '<\\/script'); fs.rmSync(path.join(DIST, 'bundle.js'));
const t = fs.readFileSync('tpl.html', 'utf8').replace('/*FLOOR*/null', () => floors).replace('/*FACE*/""', () => face).replace('/*BUNDLE*/', () => b).replaceAll('/*VER*/', () => VER);   // 顯示在開頭兩頁、遊戲中左下角、背包標題列
fs.writeFileSync(path.join(DIST, 'index.html'), t);
fs.cpSync('assets', path.join(DIST, 'assets'), { recursive: true });
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
console.log(`建置完成（版本 ${VER}）：dist/index.html ${(t.length / 1024 | 0)} KB（程式 ${(b.length / 1024 | 0)} KB）`);
