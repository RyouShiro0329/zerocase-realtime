// 建置：src/ + tpl.html + data/ + assets/ → dist/（發布成品，不進倉庫）
// 用法：node tools/build.cjs
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'); process.chdir(ROOT);
const DIST = path.join(ROOT, 'dist');
fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST, { recursive: true });
const floors = fs.readFileSync('data/floors.json', 'utf8'), face = fs.readFileSync('data/face.json', 'utf8');
execSync(`"${path.join(ROOT, 'node_modules/.bin/esbuild')}" src/main.js --bundle --minify --format=iife --target=es2020 --outfile=dist/bundle.js --log-level=warning`, { stdio: 'inherit' });
const b = fs.readFileSync('dist/bundle.js', 'utf8').replace(/<\/script/g, '<\\/script'); fs.rmSync('dist/bundle.js');
const t = fs.readFileSync('tpl.html', 'utf8').replace('/*FLOOR*/null', () => floors).replace('/*FACE*/""', () => face).replace('/*BUNDLE*/', () => b);
fs.writeFileSync('dist/index.html', t);
fs.cpSync('assets', 'dist/assets', { recursive: true });
fs.writeFileSync('dist/.nojekyll', '');
console.log(`建置完成：dist/index.html ${(t.length / 1024 | 0)} KB（程式 ${(b.length / 1024 | 0)} KB）`);
