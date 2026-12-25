// 旅館地圖產生器：tools/hotel/plan.cjs（房間格局，平面圖也用它畫）＋ tools/hotel/spec.cjs（門、窗、家具、敵人、文字）
//   → 取代 data/floors.json 裡的 hotel_* 樓層
// 用法：node tools/hotel/gen.cjs          （寫入 data/floors.json）
//       node tools/hotel/gen.cjs --check  （只檢查，不寫檔）
//       node tools/hotel/gen.cjs --out <檔案>  （街區＋新旅館寫到別的檔，不動 data/floors.json；試玩版用，加 --empty-start 開局空手，或 --start-kit fal:1,ammo762:999 開局只給指定的東西）
// 座標：平面圖的房間 [x, y, w, h] 是「牆線」座標；牆在第 x、x+w 欄與第 y、y+h 列，房間內部是 x+1..x+w-1。
// 整張地圖 41×29 格（一格約 1.9 公尺），北在上（y 小），南邊 y=28 外面是大街。
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const { W: PW, H: PH, FLOORS: PLAN } = require('./plan.cjs');
const SPEC = require('./spec.cjs');
const GW = PW + 1, GH = PH + 1;

function build(fs_) {
  const plan = PLAN.find(p => p.id === fs_.plan), tiles = new Array(GW * GH).fill('void'), styles = new Array(GW * GH).fill(''), owner = new Array(GW * GH).fill(null);
  const I = (x, y) => y * GW + x, inb = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;
  const rooms = plan.rooms.filter(r => r.k !== 'void' && !r.nogen);
  const floorOf = r => r.f || (fs_.floorOf ? fs_.floorOf(r) : 'wood');
  // 1) 牆線
  for (const r of rooms) { const [x, y, w, h] = r.r; for (let i = x; i <= x + w; i++) for (const j of [y, y + h]) if (inb(i, j) && tiles[I(i, j)] === 'void') tiles[I(i, j)] = 'wall'; for (let j = y; j <= y + h; j++) for (const i of [x, x + w]) if (inb(i, j) && tiles[I(i, j)] === 'void') tiles[I(i, j)] = 'wall'; }
  // 2) 房間內部
  for (const r of rooms) { const [x, y, w, h] = r.r, f = floorOf(r); for (let j = y + 1; j < y + h; j++) for (let i = x + 1; i < x + w; i++) { tiles[I(i, j)] = f; owner[I(i, j)] = r; } }
  for (const [x0, y0, x1, y1, t] of fs_.floors || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[I(x, y)] = t;   // 房間裡換地板（浴室的地磚）
  for (const [x0, y0, x1, y1] of fs_.walls || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[I(x, y)] = 'wall';   // 房間裡的隔間牆
  const near = (x, y) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = inb(x + dx, y + dy) && tiles[I(x + dx, y + dy)]; if (t && t !== 'wall' && t !== 'void') return t; } return 'wood'; };
  // 3) 開口（兩個走廊相接、拱門）
  for (const [x, y] of fs_.open || []) tiles[I(x, y)] = near(x, y);
  // 4) 窗
  for (const [x0, y0, x1, y1] of fs_.windows || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tiles[I(x, y)] === 'wall') {
    const w = (a, b) => inb(a, b) && tiles[I(a, b)] === 'wall'; if ((w(x - 1, y) || w(x + 1, y)) && (w(x, y - 1) || w(x, y + 1))) throw new Error(`${fs_.id} 的窗戶（${x},${y}）開在兩面牆相接的地方`);
    styles[I(x, y)] = 'window'; }
  for (const [x0, y0, x1, y1] of fs_.rails || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tiles[I(x, y)] === 'wall') styles[I(x, y)] = 'rail';   // 欄杆：擋人、不擋視線，畫成矮欄杆（2 樓露台）
  // 5) 物件
  let n = 0; const objects = [];
  const base = { rotation: 0, direction: 0, blocksMove: false, blocksLOS: false, visualRotation: 0, state: '', locked: false, condition: '', targetFloor: '', targetObject: '', arrivalX: null, arrivalY: null, enemyId: '', initialState: 'default' };
  const BLOCK = new Set(['bed', 'nightstand', 'wardrobe', 'desk', 'table', 'cabinet', 'counter', 'shelf', 'fridge', 'crate', 'cart', 'sofa', 'toilet', 'sink', 'shower', 'plant', 'chair', 'armchair', 'sidetable', 'coffeetable', 'floorlamp', 'tub', 'bin', 'console', 'prop']);   // prop：只有模型（mk）的擺設；不擋路的加 blocksMove: false
  for (const d of fs_.doors || []) {
    tiles[I(d.at[0], d.at[1])] = near(d.at[0], d.at[1]);
    objects.push({ ...base, id: `${fs_.id}-門-${++n}`, kind: 'door', name: d.name || '門', x: d.at[0] + 1, y: d.at[1] + 1, w: 1, h: 1, blocksMove: true, blocksLOS: true, state: d.open ? 'open' : 'closed', locked: !!d.locked, lockText: d.lockText || '', oneWay: d.oneWay || '', variant: d.variant || '', ...(d.tough ? { tough: d.tough } : {}), ...(d.toughText ? { toughText: d.toughText } : {}), ...(d.inside ? { inside: d.inside } : {}), ...(d.near ? { near: d.near } : {}), ...(d.who ? { who: d.who } : {}), interaction: { text: '', rewards: [] } });
  }
  for (const o of fs_.objects || []) {
    const { k, at, w = 1, h = 1, ...rest } = o;
    const obj = { ...base, id: `${fs_.id}-物件-${++n}`, kind: k, name: rest.name || k, x: at[0] + 1, y: at[1] + 1, w, h, blocksMove: rest.blocksMove ?? BLOCK.has(k), blocksLOS: false, ...rest, interaction: { text: rest.text || '', rewards: rest.rewards || [] } };
    delete obj.text; delete obj.rewards; objects.push(obj);
  }
  return { id: fs_.id, name: fs_.name, level: fs_.level, cols: GW, rows: GH, indoor: true, tiles, styles, decos: new Array(GW * GH).fill(''), objects, ...(fs_.extra || {}) };
}

if (require.main === module) {
  const oi = process.argv.indexOf('--out'), src = path.join(ROOT, 'data/floors.json'), file = oi > 0 ? path.resolve(process.argv[oi + 1]) : src, all = JSON.parse(fs.readFileSync(src, 'utf8'));
  for (const k of Object.keys(all)) if (k.startsWith('hotel_')) delete all[k];
  for (const f of SPEC.floors) all[f.id] = build(f);
  if (process.argv.includes('--empty-start')) all.hotel_3f.startEmpty = true;
  const ki = process.argv.indexOf('--start-kit'); if (ki > 0) all.hotel_3f.startKit = process.argv[ki + 1].split(',').map(t => { const [id, n] = t.split(':'); return [id, +n || 1]; });   // 例：--start-kit fal:1,ammo762:999   // 試玩版：開局空手（正式版開局還沒定案，HANDOFF D-011）
  if (process.argv.includes('--check')) { console.log('檢查完成：', SPEC.floors.map(f => f.id).join('、')); process.exit(0); }
  // 每層一行，方便看 diff
  const out = '{\n' + Object.entries(all).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n';
  fs.writeFileSync(file, out);
  console.log(`已寫入 ${path.relative(ROOT, file)}：`, SPEC.floors.map(f => `${f.id}（${all[f.id].objects.length} 個物件）`).join('、'));
}
module.exports = { build, GW, GH };
