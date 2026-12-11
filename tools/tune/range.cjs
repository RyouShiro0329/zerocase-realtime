// 試玩版（T-017 瞄準手感）：產生靶場地圖。把旅館 3 樓換成一間空房間，5、10、20 公尺各放一個不會動的靶，其他樓層照舊。
// 用法：node tools/tune/range.cjs <輸出的地圖檔>
//       ZC_FLOORS=<那個檔> ZC_DIST=<輸出資料夾> node tools/build.cjs
const fs = require('fs'), path = require('path');
const out = process.argv[2]; if (!out) { console.error('用法：node tools/tune/range.cjs <輸出的地圖檔>'); process.exit(1); }
const floors = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/floors.json'), 'utf8'));
const W = 24, H = 24, tiles = [], I = (x, y) => y * W + x;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tiles.push(x === 0 || y === 0 || x === W - 1 || y === H - 1 ? 'wall' : 'wood');
const base = { rotation: 0, direction: 0, blocksMove: false, blocksLOS: false, visualRotation: 0, state: '', locked: false, condition: '', targetFloor: '', targetObject: '', arrivalX: null, arrivalY: null, enemyId: '', initialState: 'default', w: 1, h: 1, interaction: { text: '', rewards: [] } };
// 起點在右上，靶往左下排（畫面上是正左方：看得最遠，也不會被右邊的按鈕擋住）；角度錯開，互相不擋
const sx = 20, sy = 4, DIAG = Math.PI * 3 / 4, r2 = v => Math.round(v * 1000) / 1000;
const objects = [{ ...base, id: 'range-起點', kind: 'spawn', name: '起點', x: sx, y: sy }];
for (const [d, off] of [[5, .5], [10, 0], [20, -.2]]) {
  const a = DIAG + off;
  objects.push({ ...base, id: `range-靶-${d}`, kind: 'enemy', enemyId: 'infected', state: 'idle', name: `${d} 公尺靶`, dummy: d, x: r2(sx + Math.cos(a) * d), y: r2(sy + Math.sin(a) * d) });
}
// 路燈：沿著靶道每隔幾公尺一盞，靶才看得清楚
for (const [x, y] of [[21, 7], [16, 3], [17, 11], [12, 8], [14, 16], [9, 13], [11, 20], [6, 18], [6, 22]]) objects.push({ ...base, id: `range-燈-${x}-${y}`, kind: 'lamp', name: '', x, y });
// 遊戲的目標箭頭要有一個樓梯可以指，放一個走不通的在角落
objects.push({ ...base, id: 'range-樓梯', kind: 'stairs', name: '樓梯', x: 22, y: 22, blockText: '這裡是靶場，沒有別的樓層。' });
const KIT = [['win_model70', 1], ['remington870', 1], ['fal', 1], ['mp5', 1], ['sw_model500', 1], ['pistol', 1], ['ammo308', 999], ['shell', 999], ['ammo762', 999], ['ammo9', 999], ['ammo500', 999]];
floors.hotel_3f = { id: 'hotel_3f', name: '靶場', level: 3, cols: W, rows: H, indoor: true, tune: true, startKit: KIT, tiles, styles: new Array(W * H).fill(''), decos: new Array(W * H).fill(''), objects };
fs.writeFileSync(out, JSON.stringify(floors));
console.log(`靶場地圖寫到 ${out}：` + objects.filter(o => o.kind === 'enemy').map(o => `${o.name}(${o.x},${o.y})`).join('、'));
