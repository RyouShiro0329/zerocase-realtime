// 旅館地圖檢查（2026-12-10 旅館重做）：
//  1. 家具、物件不壓在牆或地圖外；床頭靠著牆
//  2. 出口在地圖內、站得到
//  3. 樓梯：目標樓層存在、對面也有樓梯回來、上下位置對齊、抵達點站得住
//  4. 第一次造訪的路線走得通（3 樓起點 → 東梯 → 2 樓 → 宴會樓梯 → 1 樓 → 南門），沿路的重點搜索點搜得到
//  5. 鎖住的門真的擋路：第一次造訪走不到頂樓、B1、B2、研究所的讀卡門後面
//  6. data/floors.json 跟 tools/hotel 產生的一致（改格局要改 tools/hotel，不要手改 floors.json）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const FL = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/floors.json'), 'utf8'));
const { build } = require(path.join(ROOT, 'tools/hotel/gen.cjs')), SPEC = require(path.join(ROOT, 'tools/hotel/spec.cjs'));
const bad = [], ok = [];
// 暫時跳過（主人 2026-12-10）：旅館要全新設計，定案前先換回戰術版的舊旅館讓主人測連線；舊地圖不是 tools/hotel 產生的，這裡的檢查不適用。
// 新旅館用 tools/hotel 重新產生、寫回 floors.json 之後（會有 hotel_b1），這個檔案會自動恢復檢查。
if (!FL.hotel_b1) { console.log('SKIP hotel-map：旅館暫時用舊地圖（重新設計前），這項檢查先跳過'); process.exit(0); }
const HOTEL = Object.keys(FL).filter(k => k.startsWith('hotel_'));
const BLOCKING = o => o.blocksMove && !['door', 'stairs', 'exit', 'enemy', 'spawn'].includes(o.kind);
const at = (F, x, y) => x < 0 || y < 0 || x >= F.cols || y >= F.rows ? 'void' : F.tiles[y * F.cols + x];
const cells = o => { const r = []; for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) r.push([o.x - 1 + i, o.y - 1 + j]); return r; };

// 6. 產生器一致
for (const f of SPEC.floors) if (JSON.stringify(build(f)) !== JSON.stringify(FL[f.id])) bad.push(`${f.id} 跟 tools/hotel 產生的不一樣：請執行 node tools/hotel/gen.cjs`);

// 1. 物件位置
for (const id of HOTEL) {
  const F = FL[id];
  if (typeof F.level !== 'number') bad.push(`${id} 沒有 level（樓層高低）`);
  for (const o of F.objects) for (const [x, y] of cells(o)) {
    const t = at(F, x, y);
    if (t === 'void') bad.push(`${id} 的「${o.name}」在地圖外或挑空處（${x},${y}）`);
    else if (t === 'wall' && o.kind !== 'door') bad.push(`${id} 的「${o.name}」壓在牆上（${x},${y}）`);
  }
  for (const o of F.objects.filter(o => o.kind === 'bed' && o.head)) {
    const [dx, dy] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[o.head];
    const hx = dx > 0 ? o.x - 1 + o.w : dx < 0 ? o.x - 2 : o.x - 1, hy = dy > 0 ? o.y - 1 + o.h : dy < 0 ? o.y - 2 : o.y - 1;
    if (at(F, hx, hy) !== 'wall') bad.push(`${id} 的「${o.name}」床頭沒有靠牆（床頭朝 ${o.head}）`);
  }
}

// 走路：不是牆、不是挑空、沒有擋路的家具；門要沒鎖（關著的門可以推開）
function walk(F) {
  const n = F.cols * F.rows, ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) ok[i] = F.tiles[i] !== 'wall' && F.tiles[i] !== 'void' ? 1 : 0;
  for (const o of F.objects) { if (BLOCKING(o)) for (const [x, y] of cells(o)) ok[y * F.cols + x] = 0; if (o.kind === 'stairs') for (const [x, y] of cells(o)) ok[y * F.cols + x] = 0; }
  for (const o of F.objects.filter(o => o.kind === 'door')) ok[(o.y - 1) * F.cols + o.x - 1] = o.locked ? 0 : 1;
  return ok;
}
function reach(F, sx, sy) {
  const ok = walk(F), seen = new Uint8Array(F.cols * F.rows), q = [[sx, sy]]; seen[sy * F.cols + sx] = 1;
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= F.cols || ny >= F.rows) continue; const k = ny * F.cols + nx; if (!seen[k] && ok[k]) { seen[k] = 1; q.push([nx, ny]); } } }
  // 站在物件旁邊就算到得了（搜索、上樓梯都是站在旁邊按）
  return o => cells(o).some(([x, y]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen[(y + dy) * F.cols + x + dx]));
}

// 3. 樓梯
for (const id of HOTEL) for (const s of FL[id].objects.filter(o => o.kind === 'stairs' && o.targetFloor)) {
  const T = FL[s.targetFloor]; if (!T) { bad.push(`${id} 的樓梯「${s.name}」通到不存在的 ${s.targetFloor}`); continue; }
  const back = T.objects.find(o => o.kind === 'stairs' && (o.targetFloor === id || o.blockText) && Math.abs(o.x - s.x) <= 2 && Math.abs(o.y - s.y) <= 2);
  if (!back) bad.push(`${id} 的樓梯「${s.name}」在 ${s.targetFloor} 的同一個位置沒有對應的樓梯（上下要對齊）`);
  const ax = s.arrivalX - 1, ay = s.arrivalY - 1, w = walk(T);
  if (!w[ay * T.cols + ax]) bad.push(`${id} 的樓梯「${s.name}」抵達 ${s.targetFloor} 的位置（${ax},${ay}）站不住`);
}

// 4. 第一次造訪的路線
const F3 = FL.hotel_3f, F2 = FL.hotel_2f, F1 = FL.hotel_1f;
const sp = F3.objects.find(o => o.kind === 'spawn'), r3 = reach(F3, sp.x - 1, sp.y - 1);
const down3 = F3.objects.find(o => o.kind === 'stairs' && o.targetFloor === 'hotel_2f');
const need = (F, r, pred, what) => { const o = F.objects.find(pred); if (!o) bad.push(`${F.id} 找不到${what}`); else if (!r(o)) bad.push(`${F.id} 走不到${what}`); else ok.push(what); return o; };
need(F3, r3, o => o === down3, '3 樓往 2 樓的東側樓梯');
need(F3, r3, o => o.name === '消防栓箱', '消防栓箱（消防斧）');
need(F3, r3, o => o.name === '301 書桌', '301 書桌（逃生路線圖）');
need(F3, r3, o => o.name === '房務推車', '房務推車（工作表）');
if (r3(F3.objects.find(o => o.targetFloor === 'hotel_rf'))) bad.push('3 樓第一次就走得到頂樓（往頂樓的門應該鎖著）');
const r2 = reach(F2, down3.arrivalX - 1, down3.arrivalY - 1);
const down2 = need(F2, r2, o => o.kind === 'stairs' && o.targetFloor === 'hotel_1f', '2 樓往 1 樓的宴會樓梯');
need(F2, r2, o => o.name === '保全', '保全屍體（貝瑞塔）');
need(F2, r2, o => o.name === '206 行李', '206 行李（9mm 子彈）');
if (F2.objects.some(o => o.kind === 'stairs' && o.targetFloor === 'hotel_3f')) bad.push('2 樓有回 3 樓的樓梯（逃生門應該是單向的）');
if (down2) {
  const r1 = reach(F1, down2.arrivalX - 1, down2.arrivalY - 1);
  need(F1, r1, o => o.kind === 'exit', '1 樓南門出口');
  need(F1, r1, o => o.name === '入住簿', '入住簿');
  need(F1, r1, o => o.name === '值班書桌', '辦公室值班書桌（維修單）');
  need(F1, r1, o => o.name === '備品架', '備品間備品架（鐵撬）');
  need(F1, r1, o => o.name === '讀卡鐵門', '辦公室的讀卡鐵門（看得到）');
  for (const t of ['hotel_b1', 'hotel_b2']) if (r1(F1.objects.find(o => o.targetFloor === t))) bad.push(`1 樓第一次就走得到往 ${t} 的樓梯（員工區應該鎖著）`);
  const lab = F1.objects.find(o => o.name === '讀卡鐵門');
  if (lab && !lab.locked) bad.push('研究所的讀卡鐵門沒有鎖');
}
const exit = F1.objects.find(o => o.kind === 'exit');
if (!exit || at(F1, exit.x - 1, exit.y - 1) === 'wall' || at(F1, exit.x - 1, exit.y - 1) === 'void') bad.push('1 樓出口不在地板上');

if (bad.length) { console.error('✗ hotel-map：\n  ' + [...new Set(bad)].join('\n  ')); process.exit(1); }
console.log(`✓ hotel-map：${HOTEL.length} 層，路線上 ${ok.length} 個重點都走得到，家具不壓牆、樓梯對齊、鎖門擋得住`);
