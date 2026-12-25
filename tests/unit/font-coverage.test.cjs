// 字型：遊戲裡用到的中文字都要在楷體子集裡（assets/fonts/zc-kai-coverage.txt，由 tools/font/subset.py 產生）
// 失敗時：照 tools/font/subset.py 開頭的說明重新產生子集
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '../..');
const have = new Set([...fs.readFileSync(path.join(ROOT, 'assets/fonts/zc-kai-coverage.txt'), 'utf8').trim()]);
const files = ['tpl.html', 'src/gamedata.json', 'data/floors.json', ...fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')).map(f => 'src/' + f), ...fs.readdirSync(path.join(ROOT, 'tools/hotel')).filter(f => f.endsWith('.cjs')).map(f => 'tools/hotel/' + f), ...['godot/game', 'godot/boot'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.gd')).map(f => d + '/' + f))];
const miss = new Set(); for (const f of files) for (const c of fs.readFileSync(path.join(ROOT, f), 'utf8')) if (c.codePointAt(0) > 0x2e7f && !have.has(c)) miss.add(c);
for (const f of ['zc-kai.woff2', 'zc-latin.woff2']) if (!fs.existsSync(path.join(ROOT, 'assets/fonts', f))) { console.error('✗ font-coverage：少了 assets/fonts/' + f); process.exit(1); }
if (miss.size) { console.error(`✗ font-coverage：楷體子集缺 ${miss.size} 個字：${[...miss].join('')}（執行 tools/font/subset.py 重新產生）`); process.exit(1); }
console.log(`✓ font-coverage：遊戲用到的字都在楷體子集裡（${have.size} 字）`);
