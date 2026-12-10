// 建置：src/ + tpl.html + data/ + assets/ → dist/（發布成品，不進倉庫）
// 用法：node tools/build.cjs
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'); process.chdir(ROOT);
const DIST = path.join(ROOT, 'dist');
fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST, { recursive: true });
// 版本編號：commit 前 7 碼＋建置時間（台北），顯示在背包標題列，合併後打開網站核對用
const commit = execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim();
const when = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const VER = `${commit}・${when}`;
const floors = fs.readFileSync('data/floors.json', 'utf8'), face = fs.readFileSync('data/face.json', 'utf8');
execSync(`"${path.join(ROOT, 'node_modules/.bin/esbuild')}" src/main.js --bundle --minify --format=iife --target=es2020 --outfile=dist/bundle.js --log-level=warning`, { stdio: 'inherit' });
const b = fs.readFileSync('dist/bundle.js', 'utf8').replace(/<\/script/g, '<\\/script'); fs.rmSync('dist/bundle.js');
const t = fs.readFileSync('tpl.html', 'utf8').replace('/*FLOOR*/null', () => floors).replace('/*FACE*/""', () => face).replace('/*BUNDLE*/', () => b).replaceAll('/*VER*/', () => VER);   // 背包標題列、開頭畫面角落各一個
fs.writeFileSync('dist/index.html', t);
fs.cpSync('assets', 'dist/assets', { recursive: true });
fs.writeFileSync('dist/.nojekyll', '');
console.log(`建置完成（版本 ${VER}）：dist/index.html ${(t.length / 1024 | 0)} KB（程式 ${(b.length / 1024 | 0)} KB）`);
