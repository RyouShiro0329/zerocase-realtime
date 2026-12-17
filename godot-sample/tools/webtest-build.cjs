// 建置「現有網頁技術」的測試場景：esbuild 打包（three.js 用倉庫根目錄 node_modules 的 0.160，跟即時版同一版），連同素材包輸出到指定資料夾。
// 用法：node tools/webtest-build.cjs <輸出資料夾> [素材包資料夾，預設 pack]
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../..'), SRC = path.resolve(__dirname, '../webtest');
const out = path.resolve(process.argv[2]), pack = path.resolve(process.argv[3] || path.join(__dirname, '../pack'));
const esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
fs.mkdirSync(path.join(out, 'pack'), { recursive: true });
esbuild.buildSync({ entryPoints: [path.join(SRC, 'main.js')], bundle: true, minify: true, format: 'esm', outfile: path.join(out, 'main.js'), nodePaths: [path.join(ROOT, 'node_modules')], logLevel: 'warning' });
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').replace('@COMMIT@', process.env.ZC_COMMIT || ''));
for (const f of fs.readdirSync(pack)) if (/\.(json|png|webp|glb)$/.test(f)) fs.copyFileSync(path.join(pack, f), path.join(out, 'pack', f));
console.log('網頁測試場景：', out, fs.readdirSync(out).map(f => f).join(' '));
