// 給 tests/loot.gd 的對照答案：一串隨機的放入、拿走，用舊版 src/gear.js 跑一遍，記下每一步背包的樣子。
// 用法：node godot/tests/bag_ops.cjs 輸出.json
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../..'), esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
const code = esbuild.buildSync({ entryPoints: [path.join(ROOT, 'src/gear.js')], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); const { ITEMS, INV, layout, add, take, count, usedCells } = mod.exports;
let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = a => a[Math.floor(rnd() * a.length)];
const ids = Object.keys(ITEMS), out = [];
for (let i = 0; i < 1500; i++) {
  if (i % 300 === 0) INV.items.length = 0;   // 每 300 步清空一次，才會同時測到空的和滿的
  const op = rnd() < .62 ? 'add' : 'take', id = op === 'take' && INV.items.length && rnd() < .8 ? pick(INV.items).id : pick(ids), n = 1 + Math.floor(rnd() * (rnd() < .2 ? 40 : 4)), got = (op === 'add' ? add : take)(id, n);
  out.push({ clear: i % 300 === 0, op, id, n, got, count: count(id), used: usedCells(), items: INV.items.map(t => [t.id, t.n]), pos: (layout(INV.items) || { pos: [] }).pos.map(p => [p.it.id, p.it.n, p.r, p.c]) });
}
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log(out.length + ' 步');
